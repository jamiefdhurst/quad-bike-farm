import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { Bench } from '../src/workshop/bench.ts';
import { HandJobHost } from '../src/workshop/handJobHost.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS, JOBS, withEngineRunning } from '../src/workshop/benchJobs.ts';
import { TUNE_JOBS } from '../src/workshop/tuneSteps.ts';
import { YARD_JOB_BY_ID } from '../src/workshop/yardJobs.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { ToolKit } from '../src/items/toolKit.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { WorkshopManual } from '../src/workshop/manualHost.ts';
import { ManualBook, chapter, factsOf } from '../src/workshop/manual.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { stream } from '../src/core/random.ts';
import { vehiclesFor } from './helpers/partReach.js';
import { playStandIn, playAtBench, playInYard, putAway, takeTool } from './helpers/playByHand.js';

// A job done by hand, begun from the bench menu (#220), with a stand-in game (game.ts is never built in tests) and the Farm 300's real
// model, so the parts the job spec names are the ones on the quad.
let farm300Model;
let liftSeat;
let quadModelOf;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  const { buildQuadModel } = await import('../src/vehicle/quadModel.ts');
  const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.ts');
  const spec = QUAD_SPECS.find((s) => s.id === 'farm300');
  farm300Model = () => buildQuadModel({ bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style, chokeStyle: spec.chokeStyle });
  const { poseSeat } = await import('../src/vehicle/underSeat.ts');
  liftSeat = poseSeat;
  quadModelOf = (id) => {
    const q = QUAD_SPECS.find((s) => s.id === id);
    return buildQuadModel({ bodyColor: q.bodyColor, dashStyle: q.dashStyle, style: q.style, chokeStyle: q.chokeStyle });
  };
});

function setup(id = 'farm300', given = null) {
  const model = given ?? (id === 'farm300' ? farm300Model() : new THREE.Group());
  model.updateMatrixWorld(true);
  const unit = {
    id,
    label: id,
    name: id,
    model: id,
    spec: { id },
    engine: { isRunning: false, state: 'off', wear: 0.4, fouling: 0.6, mixture: 0, rich: 0, oilRich: 0, params: { strokes: 4 } },
    quad: { model, speed: 0, faults: {}, position: new THREE.Vector3() },
  };
  const items = [];
  const kit = new ToolKit();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  scene.add(camera);
  // The shelf, and a new part fetched off it into your hands (#2189): `useOn` fetches the step's part as a player would before E on it.
  const shelf = {
    n: { plug: 2 }, inHand: null, laid: null,
    count(p) { return this.n[p] ?? 0; }, take(p) { this.n[p]--; },
    move(lot, where) { if (where === 'job') [this.laid, this.inHand] = [lot, null]; },
    fit(id, n, where = 'hand') { const had = where === 'job' ? this.laid : this.inHand; if (had?.id !== id) return false; if (where === 'job') this.laid = null; else this.inHand = null; return true; },
    unlay() { this.laid = null; },
  };
  const game = {
    scene,
    camera,
    interaction: { add: (item) => (items.push(item), item) },
    hud: { toast: vi.fn() },
    audioHub: { useCue: vi.fn() },
    player: { isRiding: false },
    input: { isDown: () => true, wasPressed: () => false },
    spares: shelf,
    companions: [],
    notice: vi.fn(),
    notebook: { note: vi.fn() },
    girlBenchFinished: vi.fn(),
    farmJobs: { serviceJobNoted: vi.fn() },
    toolBoard: { kit, models: {}, sync: vi.fn(), benchWhyNot: (slots) => kit.whyNot(slots, true) },
    world: { layout: { bench: { x: 0, z: 0, yaw: 0, length: 2, height: 0.9 } }, heightAt: () => 0 },
  };
  const bench = Object.assign(Object.create(Bench.prototype), {
    game, params: { ...DEFAULT_BENCH_PARAMS }, unit, job: null, row: 0, held: null, partModel: null, laid: null, hidden: [], services: new Map(),
    render: () => {}, canBegin: () => true, stillFound: () => false, close: vi.fn(function () { this.unit = null; this.job = null; }),
  });
  bench.hand = new HandJobHost(game, bench);
  const itemFor = (key) => items.find((i) => i.target === bench.hand.proxies[key]);
  return { bench, game, unit, kit, items, itemFor, shelf };
}

/**
 * The new part the step on `key` fits fetched off the shelf into your hands (#2189), as a player brings it: off the count as it comes, and laid
 * ready by its part first where the step is done with a tool (the tool put by for that press, and back in your hands after).
 */
function fetchFor(t, key) {
  const hand = t.bench?.hand?.hand;
  const want = hand?.fits;
  const act = hand?.act;
  if (!want || !t.shelf || act?.on !== key || t.shelf.inHand || t.shelf.count(want.id) < want.n) return;
  for (let i = 0; i < want.n; i++) t.shelf.take(want.id);
  t.shelf.inHand = { ...want };
  if (act.with === 'hand') return;
  const tool = t.kit.held();
  if (tool) t.kit.put(tool, 'board');
  t.itemFor(key).interact(); // laid ready by its part
  if (tool) t.kit.put(tool, 'held');
}

/** E pressed on a part, then held for `seconds`, then let go. */
function useOn(t, key, seconds = 0) {
  const item = t.itemFor(key);
  fetchFor(t, key);
  item.interact();
  for (let s = 0; s < seconds; s += 1 / 60) {
    item.hold(1 / 60);
    t.bench.update(1 / 60);
  }
  t.game.input.isDown = () => false;
  t.bench.update(1 / 60);
  t.game.input.isDown = () => true;
}

describe('a job by hand, begun from the bench menu', () => {
  it("the Farm 300's plug leaves the menu, and the guide names the step and picks out its part on the quad", () => {
    const t = setup();
    t.bench.begin('plug');
    expect(t.bench.close).toHaveBeenCalled();
    expect(t.bench.job).toBeNull();
    expect(t.bench.hand.active).toBe(true);
    expect(t.bench.hand.status()).toMatch(/^Change the spark plug\nPull the plug cap off: the plug cap, on the left of the cylinder head/);
    t.bench.update(0.1);
    const cap = t.unit.quad.model.getObjectByName('plugCap');
    expect(cap.isMesh).toBe(true);
    expect(t.bench.hand.glowing).toEqual([cap]); // the cap glows
    expect(cap.material.depthTest).toBe(false); // and draws over the tank it sits under
    expect(t.itemFor('plugCap').prompt()).toEqual({ action: 'Pull the plug cap off', hold: false });
    // The cap off: the guide moves on to the plug, in its seat on the head, and the plug there glows.
    useOn(t, 'plugCap');
    expect(t.bench.hand.hand.guide()).toMatchObject({ text: 'Undo the old plug with the spanner', part: 'plug', node: 'plugSeat', tool: 'plug spanner' });
    t.bench.update(0.1);
    const seat = t.unit.quad.model.getObjectByName('plugSeat');
    expect(t.bench.hand.plug.parent).toBe(seat);
    expect(t.bench.hand.glowing.length).toBeGreaterThan(0);
    expect(t.bench.hand.glowing.every((m) => t.bench.hand.plug.getObjectById(m.id))).toBe(true);
    expect(cap.position.length()).toBeGreaterThan(0.03); // hanging back off the head
  });

  it('the plug is changed with the plug spanner on it: it sits on the plug while it turns, and the job is done and noted', () => {
    const t = setup();
    t.bench.begin('plug');
    useOn(t, 'plugCap');
    expect(t.itemFor('plug').prompt()).toMatchObject({ info: 'Undo the old plug with the spanner: it wants the plug spanner' });
    t.itemFor('plug').interact(); // the new plug, with the old one still in
    expect(t.game.hud.toast).toHaveBeenLastCalledWith("A new plug won't go in with the old one still in");
    t.kit.takeOut('plugSpanner');
    t.game.toolBoard.models.plugSpanner = new THREE.Group();
    const item = t.itemFor('plug');
    item.interact();
    item.hold(1 / 60);
    t.bench.update(1 / 60);
    expect(t.game.toolBoard.models.plugSpanner.parent).toBe(t.bench.hand.pose); // its working end on the plug
    useOn(t, 'plug', 1.2);
    expect(t.bench.held?.reading.part).toBe('plug'); // out, and held up to look at
    t.itemFor('plug').interact(); // laid on the bench
    expect(t.bench.held).toBeNull();
    t.kit.putInBox();
    useOn(t, 'plug'); // the new one in by hand
    expect(t.shelf.n.plug).toBe(1);
    t.kit.takeOut('plugSpanner');
    useOn(t, 'plug', 0.9);
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.engine.fouling).toBe(0);
    expect(t.game.notebook.note).toHaveBeenCalledWith(t.unit, { kind: 'job', job: 'plug', botched: false }, { by: 'you' });
    const cap = t.unit.quad.model.getObjectByName('plugCap');
    expect(cap.position.length()).toBe(0); // the cap back on
    expect(cap.material.depthTest).toBe(true); // and the quad's own material back
  });

  it('a vehicle with no spec for the job runs it in the menu as before, and so does a full service', () => {
    const t = setup('hornet');
    t.bench.begin('brake'); // not done by hand yet (#1467)
    expect(t.bench.job).toBeInstanceOf(BenchJob);
    expect(t.bench.hand.active).toBe(false);
    const f = setup();
    f.bench.begin('plug', true);
    expect(f.bench.job).toBeInstanceOf(BenchJob);
    expect(f.bench.hand.active).toBe(false);
  });
});

describe('a job by hand, as you work it', () => {
  it('clicks when the new plug is snug, and says so, so you know when to let go', () => {
    const t = setup();
    t.bench.begin('plug');
    for (let i = 0; i < 2; i++) t.bench.hand.debugStep(); // the cap off, the old plug out and held up
    t.itemFor('plug').interact(); // laid on the bench
    useOn(t, 'plug'); // the new one in
    t.kit.takeOut('plugSpanner');
    const item = t.itemFor('plug');
    item.interact();
    t.game.audioHub.useCue.mockClear();
    for (let s = 0; s < 0.5; s += 1 / 60) item.hold(1 / 60);
    expect(t.game.audioHub.useCue).not.toHaveBeenCalledWith('latch');
    for (let s = 0; s < 0.15; s += 1 / 60) item.hold(1 / 60);
    expect(t.game.audioHub.useCue.mock.calls.filter(([c]) => c === 'latch')).toHaveLength(1);
    expect(t.bench.hand.status()).toMatch(/Snug: let go now$/);
  });

  it('the new plug shows as a ghost in the hole at the fit step, glowing', () => {
    const t = setup();
    t.bench.begin('plug');
    t.bench.hand.debugStep();
    t.bench.hand.debugStep();
    t.itemFor('plug').interact();
    expect(t.bench.hand.hand.step.id).toBe('fit');
    t.bench.update(0.1);
    expect(t.bench.hand.glowing.length).toBeGreaterThan(0);
    expect(t.bench.hand.glowing.every((m) => m.material.opacity < 1)).toBe(true);
  });

  it('draws over the bodywork only while you are stood at it', () => {
    const t = setup();
    t.bench.begin('plug');
    t.bench.update(0.1);
    expect(t.bench.hand.glowing.length).toBe(1);
    t.game.camera.position.set(10, 1.6, 0);
    t.game.camera.updateMatrixWorld(true);
    t.bench.update(0.1);
    expect(t.bench.hand.xrayed.size).toBe(0);
    expect(t.unit.quad.model.getObjectByName('plugCap').material.depthTest).toBe(true);
  });

  it('a wrong ring spanner sits flat on top of the plug\'s hex, too small to go round it', () => {
    const t = setup();
    t.bench.begin('plug');
    t.bench.hand.debugStep();
    t.kit.takeOut('spanner13');
    t.game.toolBoard.models.spanner13 = new THREE.Group();
    t.itemFor('plug').interact();
    t.itemFor('plug').hold(1 / 60);
    t.bench.update(1 / 60);
    expect(t.game.toolBoard.models.spanner13.parent).toBe(t.bench.hand.pose);
    expect(t.bench.hand.pose.position.z).toBeCloseTo(0.02);
  });

  it('stopped with the old plug held up, it goes back in, and the bench opens again', () => {
    const t = setup();
    t.bench.begin('plug');
    t.bench.hand.debugStep();
    t.bench.hand.debugStep();
    expect(t.bench.held).not.toBeNull();
    expect(t.bench.prompt()).toEqual({ text: 'Lay the old part down first' });
    t.unit.engine.isRunning = true;
    t.bench.update(1 / 60);
    expect(t.bench.hand.active).toBe(false);
    expect(t.bench.held).toBeNull();
  });

  it('the bench menu waits while a job by hand is on', () => {
    const t = setup();
    t.bench.begin('plug');
    expect(t.bench.prompt()).toEqual({ text: 'Finish the spark plug by hand first' });
  });
});

describe("taking hold of a barn find's tarp (#2120)", () => {
  let buildTarp;
  let buildPloverModel;
  let Interaction;
  let unitPrompt;
  let PLOVER_PROXY;
  beforeAll(async () => {
    ({ buildTarp } = await import('../src/vehicle/rustyLook.ts'));
    ({ buildPloverModel, PLOVER_PROXY } = await import('../src/vehicle/ploverModel.ts'));
    ({ Interaction } = await import('../src/interaction/interaction.ts'));
    ({ unitPrompt } = await import('../src/interaction/unitPrompt.ts'));
  });

  /**
   * The old bike (or the rusty quad, a Farm 300 underneath) under its tarp with "Take the tarp off" begun at the bench, in a stand-in game
   * with the real Interaction choosing what you look at: the job's parts, and the vehicle's own target, a box round it as quad.ts makes it.
   */
  function underTarp(id) {
    const model = id === 'plover' ? buildPloverModel() : farm300Model();
    (model.getObjectByName('bodyRoot') ?? model).add(buildTarp(model));
    model.updateMatrixWorld(true);
    const t = setup(id, model);
    t.unit.barnFind = { tarpOff: false, finished: new Set(), finish: vi.fn() };
    const interaction = new Interaction();
    const add = interaction.add.bind(interaction);
    interaction.add = (item) => (t.items.push(item), add(item));
    t.game.interaction = interaction;
    const box = id === 'plover' ? PLOVER_PROXY : { w: 1.25, h: 1.45, d: 2.2 };
    const tarp = model.getObjectByName('tarp');
    const bounds = new THREE.Box3().setFromObject(tarp);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(box.w, box.h, box.d), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = bounds.min.y + box.h / 2;
    model.add(proxy);
    model.updateMatrixWorld(true);
    const vehicle = interaction.add({ unit: t.unit, target: proxy, prompt: () => unitPrompt({ bench: t.bench }, t.unit), feedback: 'own', interact: () => {} });
    t.bench.begin('tarp');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.1);
    return { t, model, tarp, bounds, interaction, vehicle };
  }

  /**
   * Looks at the tarp from where you would stand, on `face` ('side', 'top' or 'end'), each from the eye 1.6 m up and about 0.8 m off it:
   * a 3 by 3 spread of aims over that face, kept only where the look's first hit on the vehicle is the tarp.
   */
  function looks(u, face) {
    const { bounds: b, model, tarp } = u;
    const c = b.getCenter(new THREE.Vector3());
    const size = b.getSize(new THREE.Vector3());
    const floor = b.min.y;
    const out = [];
    const ray = new THREE.Raycaster();
    ray.camera = u.t.game.camera; // the lamps' sprites want one
    const seen = (from, to) => {
      ray.set(from, to.clone().sub(from).normalize());
      return ray.intersectObject(model, true).find((x) => x.object.visible && x.object.material?.visible !== false);
    };
    for (const s of [-1, 1]) for (const f of [0.2, 0.5, 0.8]) for (const h of [0.2, 0.5, 0.8]) {
      // A spot on the tarp's face, found by a probe straight at it from well off, then looked at from where you would stand.
      let probe;
      let eye;
      if (face === 'side') {
        probe = [new THREE.Vector3(c.x + s * 5, floor + size.y * (0.15 + 0.7 * h), b.min.z + size.z * f), new THREE.Vector3(c.x, floor + size.y * (0.15 + 0.7 * h), b.min.z + size.z * f)];
        eye = new THREE.Vector3(c.x + s * (size.x / 2 + 0.8), floor + 1.6, c.z);
      } else if (face === 'end') {
        probe = [new THREE.Vector3(b.min.x + size.x * f, floor + size.y * (0.15 + 0.7 * h), c.z + s * 5), new THREE.Vector3(b.min.x + size.x * f, floor + size.y * (0.15 + 0.7 * h), c.z)];
        eye = new THREE.Vector3(c.x, floor + 1.6, c.z + s * (size.z / 2 + 0.8));
      } else {
        const x = c.x + s * size.x * 0.25 * f;
        probe = [new THREE.Vector3(x, b.max.y + 5, b.min.z + size.z * (0.2 + 0.6 * h)), new THREE.Vector3(x, floor, b.min.z + size.z * (0.2 + 0.6 * h))];
        eye = new THREE.Vector3(c.x + s * (size.x / 2 + 0.3), floor + 1.6, c.z);
      }
      const spot = seen(...probe);
      if (spot?.object !== tarp) continue;
      const first = seen(eye, spot.point);
      if (first?.object !== tarp) continue; // something of the vehicle in the way: not a look at the tarp
      out.push({ eye, dir: spot.point.clone().sub(eye).normalize(), name: `${face} ${s > 0 ? '+' : '-'} ${f} ${h} at ${first.distance.toFixed(2)} m` });
    }
    return out;
  }

  /** What the Interaction picks for look `l`, at the player's 3.2 m reach (player/playerParams.ts). */
  function focus(u, l) {
    u.t.game.camera.position.copy(l.eye);
    u.t.game.camera.updateMatrixWorld(true);
    return u.interaction.update({ getViewRay: (r) => r.set(l.eye, l.dir) }, 3.2);
  }

  /** E pressed on what look `l` is on, then held for `seconds`, then let go, as useOn does. */
  function eOn(u, l, seconds = 0) {
    const item = focus(u, l);
    item.interact?.();
    for (let s = 0; s < seconds; s += 1 / 60) {
      focus(u, l)?.hold?.(1 / 60);
      u.t.bench.update(1 / 60);
    }
    u.t.game.input.isDown = () => false;
    u.t.bench.update(1 / 60);
    u.t.game.input.isDown = () => true;
    return item;
  }

  for (const id of ['plover', 'rusty']) {
    it(`${id}: every look at its tarp, from the sides, the top and the ends, is on the tarp, with the job on`, () => {
      const u = underTarp(id);
      const misses = [];
      let n = 0;
      for (const face of ['side', 'top', 'end']) {
        const ls = looks(u, face);
        expect(ls.length, `${face} looks that land on the tarp`).toBeGreaterThan(3);
        for (const l of ls) {
          n++;
          const item = focus(u, l);
          if (item?.target !== u.t.bench.hand.proxies.tarp) misses.push(`${l.name}: ${JSON.stringify(item?.prompt() ?? null)}`);
        }
      }
      expect(misses, `${misses.length} of ${n} looks`).toEqual([]);
    });

    for (const face of ['side', 'top', 'end']) {
      it(`${id}: the tarp job from the first step to "The tarp is off", looking at the tarp's ${face}`, () => {
        const u = underTarp(id);
        const [l] = looks(u, face);
        expect(focus(u, l)?.prompt()).toEqual({ action: 'Untie the old ropes (the tarp)', hold: false });
        eOn(u, l);
        expect(focus(u, l)?.prompt()).toMatchObject({ action: 'Drag the tarp off, and mind the dust', hold: true });
        eOn(u, l, 1.3);
        expect(focus(u, l)?.prompt()).toMatchObject({ hold: false });
        eOn(u, l);
        expect(u.t.bench.hand.active, 'the job done').toBe(false);
        const said = [...u.t.game.hud.toast.mock.calls, ...u.t.game.notice.mock.calls].flat().map(String);
        expect(said.some((s) => s.startsWith('The tarp is off')), said.join(' | ')).toBe(true);
      });
    }
  }

  it("the whole tarp glows as the step's part while the job is on, stood at its side, its top or either end", () => {
    for (const id of ['plover', 'rusty']) {
      const u = underTarp(id);
      for (const face of ['side', 'top', 'end']) for (const l of looks(u, face)) {
        focus(u, l);
        u.t.bench.update(0.1);
        expect(u.t.bench.hand.glowing, `${id} ${l.name}`).toEqual([u.tarp]);
      }
    }
  });

  it('the report (#2117) looks across the whole tarp, its own shape, and every look reaches it; the flash draws the tarp\'s own shape', () => {
    for (const id of ['plover', 'rusty']) {
      const u = underTarp(id);
      const host = u.t.bench.hand;
      const [tarp] = host.targets().filter((r) => r.uses);
      expect(tarp, id).toMatchObject({ key: 'tarp', onModel: true, inSight: true, drawn: true, focused: true });
      expect(tarp.looks, id).toBeGreaterThan(4);
      expect(tarp.hits, id).toBe(tarp.looks);
      expect(tarp.stand.eye.distanceTo(tarp.stand.feet), id).toBeCloseTo(1.62, 5); // a stand-in player has no params: the game's eye height
      host.debugFlash();
      expect(host.flash.ball.geometry, id).toBe(u.tarp.geometry);
      expect(host.flash.ball.material, id).toBe(host.flash.bright);
      host.debugFlash(true);
    }
  });

  it("the vehicle's own line under the tarp says to look at the tarp while the job is on, and the workbench only before", () => {
    const u = underTarp('plover');
    expect(JSON.stringify(u.vehicle.prompt())).not.toMatch(/workbench/);
    expect(u.vehicle.prompt()).toEqual({ text: 'The old bike: under its tarp   ·   look at the tarp to take it off' });
    u.t.bench.hand.stop();
    expect(u.vehicle.prompt()).toEqual({ text: 'The old bike: an old shape under a tarp   ·   take it off at the workbench' });
  });
});

describe('whether a look reaches each part a job is on (#2117)', () => {
  let Interaction;
  beforeAll(async () => {
    ({ Interaction } = await import('../src/interaction/interaction.ts'));
  });

  /**
   * The Farm 300 at the bench in a stand-in game with the real Interaction choosing what you look at, as the tarp's tests have it: the job's
   * parts, and the vehicle's own target, a box round it as quad.ts makes it.
   */
  function atBench() {
    const t = setup();
    const interaction = new Interaction();
    const add = interaction.add.bind(interaction);
    interaction.add = (item) => (t.items.push(item), add(item));
    t.game.interaction = interaction;
    const model = t.unit.quad.model;
    const foot = new THREE.Box3().setFromObject(model).min.y;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.45, 2.2), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = foot + 1.45 / 2;
    model.add(proxy);
    model.updateMatrixWorld(true);
    t.unit.quad.proxy = proxy;
    const vehicle = interaction.add({ unit: t.unit, target: proxy, prompt: () => 'Ride the Farm 300', feedback: 'own', interact: () => {} });
    Object.assign(t.game.player, { position: new THREE.Vector3(0, foot, 2), yaw: 0, pitch: 0, params: { interactRange: 3.2, eyeHeight: 1.62 } });
    t.game.camera.position.set(0, foot + 1.62, 2);
    t.game.camera.updateMatrixWorld(true);
    return { t, interaction, vehicle };
  }

  it("the Farm 300's plug change: each of its parts named with whether a look focuses it, and the vehicle where a look misses its ball", () => {
    const { t } = atBench();
    t.bench.begin('plug');
    t.bench.update(0.1);
    const host = t.bench.hand;
    const report = host.targets();
    expect(report.map((r) => r.name)).toEqual(Object.values(host.hand.parts).map((p) => p.name)); // every part the job names, in order
    expect(report.filter((r) => r.uses).map((r) => r.key)).toEqual(['plugCap', 'plug']); // the two it works on
    for (const r of report.filter((x) => x.onModel)) {
      expect(typeof r.focused, r.name).toBe('boolean');
      expect(r.stand, `${r.name}: somewhere to stand within reach`).not.toBeNull();
      expect(r.looks, r.name).toBeGreaterThan(0);
      if (!r.focused) expect(r.landsOn, r.name).toBeTruthy();
    }
    expect(report.find((r) => r.key === 'plugCap')).toMatchObject({ uses: true, onModel: true, inSight: true, drawn: true });
    expect(report.find((r) => r.key === 'plug')).toMatchObject({ uses: true, onModel: true });
    expect(report.find((r) => r.key === 'drainPlug')).toMatchObject({ uses: false, onModel: true });
    expect(report.find((r) => r.key === 'batteryTerminals'), 'under the seat, made the first time it comes off').toMatchObject({ onModel: false, landsOn: 'nothing' });
    // Moved off its drawn cap, the cap's ball is missed by a look at the cap: the vehicle's own target is what the look lands on. (The
    // plug's, in its seat under the cap, goes too: a look at the cap that misses the cap's ball is on the plug's, as the report finds.)
    host.proxies.plugCap.position.add(new THREE.Vector3(0, 0.3, 0));
    host.proxies.plug.position.add(new THREE.Vector3(0, 0.3, 0));
    t.unit.quad.model.updateMatrixWorld(true);
    const cap = host.targets().find((r) => r.key === 'plugCap');
    expect(cap).toMatchObject({ focused: false, landsOn: 'the vehicle', hits: 0 });
    expect(cap.misses['the vehicle']).toBe(cap.looks);
    const text = host.debugTargets();
    expect(text).toMatch(/^Change the spark plug on the farm300: 2 parts it works on, a look reaches [01]; \d+ more parts it names, \d+ of them not on the model now, a look reaches \d+\n/);
    expect(text.split('\n')[1]).toMatch(/^the plug cap: a look lands on the vehicle, 0 of \d+ looks across it \(missed: the vehicle \d+\)$/);
    for (const r of report) expect(text).toContain(`the ${r.name}`);
    const short = host.debugTargets(null, { short: true }).split('\n');
    expect(short).toHaveLength(3); // the head, and the two parts it works on
    expect(short[2]).toMatch(/^the spark plug: /);
  });

  it('a part where another part\'s ball is in the way names that part, and a part not on the model says so', () => {
    const { t } = atBench();
    t.bench.begin('plug');
    t.bench.update(0.1);
    const host = t.bench.hand;
    const cap = t.unit.quad.model.getObjectByName('plugCap');
    // The drain plug's ball moved onto the cap: a look at the cap is on the drain plug, whose ball is as near and as high in priority.
    const at = cap.localToWorld(new THREE.Vector3().copy(host.proxies.plugCap.position));
    host.proxies.drainPlug.parent.worldToLocal(at);
    host.proxies.drainPlug.position.copy(at);
    host.proxies.plugCap.position.add(new THREE.Vector3(0, 0.3, 0));
    t.unit.quad.model.updateMatrixWorld(true);
    expect(Object.keys(host.targets().find((r) => r.key === 'plugCap').misses)).toContain('the drain plug');
    delete host.nodes.tappetCovers;
    expect(host.targets().find((r) => r.key === 'tappetCovers')).toMatchObject({ onModel: false, landsOn: 'nothing' });
    expect(host.debugTargets()).toContain('the tappet covers (not part of this job): not on the model now');
    // Another vehicle's own target over the cap is named, not taken for this one.
    const other = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4));
    t.game.scene.add(other);
    other.position.copy(cap.getWorldPosition(new THREE.Vector3()));
    other.updateMatrixWorld(true);
    t.game.interaction.add({ unit: { label: 'Pony' }, target: other, priority: 3, prompt: () => 'Ride it', feedback: 'own', interact: () => {} });
    expect(host.targets().find((r) => r.key === 'plugCap').landsOn).toBe('the Pony');
  });

  it('a place to stand is clear of the vehicle, on its floor, with the eye at eye height and within reach of the part', async () => {
    const { placesToStand, floorUnder } = await import('../src/workshop/partReach.ts');
    const { t } = atBench();
    const model = t.unit.quad.model;
    const cap = model.getObjectByName('plugCap').getWorldPosition(new THREE.Vector3());
    const places = placesToStand(cap, model, { reach: 2.2, eyeHeight: 1.62 });
    expect(places.length).toBeGreaterThan(0);
    const box = new THREE.Box3(); // round what is drawn: the box you point at to ride it is a little wider than the quad
    model.traverseVisible((o) => { if (o.isMesh && [o.material].flat().every((m) => m.visible)) box.union(new THREE.Box3().setFromObject(o)); });
    const floor = floorUnder(model);
    for (const p of places) {
      expect(p.feet.y).toBeCloseTo(floor, 5);
      expect(p.eye.y - p.feet.y).toBeCloseTo(1.62, 5);
      expect(p.eye.distanceTo(cap)).toBeLessThanOrEqual(2.2);
      const clear = p.feet.x <= box.min.x - 0.29 || p.feet.x >= box.max.x + 0.29 || p.feet.z <= box.min.z - 0.29 || p.feet.z >= box.max.z + 0.29;
      expect(clear, `${p.feet.toArray()} off the quad`).toBe(true);
    }
    const near = places.map((p) => p.eye.distanceTo(cap));
    expect(near).toEqual([...near].sort((a, b) => a - b)); // nearest first
    expect(placesToStand(cap, model, { reach: 0.5, eyeHeight: 1.62 })).toEqual([]); // nowhere you can stand is that near
  });

  it('byhand targets, flash and aim each say what they did; the flash walks the parts a second each, red where a look misses, and stops', () => {
    const { t } = atBench();
    const host = t.bench.hand;
    expect(host.debugTargets()).toBe('no job by hand under way, and no vehicle by the open toolbox');
    expect(host.debugFlash()).toBe('no job by hand under way, and no vehicle by the open toolbox');
    expect(host.debugAim('plugCap')).toBe('no job by hand under way, and no vehicle by the open toolbox');
    t.bench.unitAtBench = () => t.unit;
    expect(host.debugTargets('plug')).toMatch(/^Change the spark plug on the farm300: /); // started as byhand plug does, then the report
    expect(host.active).toBe(true);
    t.bench.update(0.1);
    host.proxies.plugCap.position.add(new THREE.Vector3(0, 0.3, 0)); // the cap's ball off its cap (and the plug's from under it): red
    host.proxies.plug.position.add(new THREE.Vector3(0, 0.3, 0));
    t.unit.quad.model.updateMatrixWorld(true);
    const { ball, bright, red } = host.flash;
    expect(host.debugFlash()).toMatch(/^flashing 2 parts in turn \(Change the spark plug on the farm300\), [12] of them red where a look can't reach them: byhand flash off stops it$/);
    expect(host.flash.ball.parent).toBe(t.game.scene);
    const names = [];
    for (let i = 0; i < host.flash.parts.length; i++) {
      names.push(host.flash.now.name);
      const target = host.proxies[Object.keys(host.hand.parts).find((k) => host.hand.parts[k].name === host.flash.now.name)];
      expect(host.flash.ball.position.distanceTo(target.getWorldPosition(new THREE.Vector3())), host.flash.now.name).toBeLessThan(1e-6);
      // The ball and looks made at load (#1806): the target's own shape, and one of the two looks, never anything new.
      expect(host.flash.ball, 'the same ball').toBe(ball);
      expect(host.flash.ball.geometry, host.flash.now.name).toBe(target.geometry);
      expect(host.flash.ball.material, host.flash.now.name).toBe(host.flash.now.reached ? bright : red);
      expect(host.status()).toMatch(new RegExp(`^Flash ${i + 1} of ${host.flash.parts.length}: the ${host.flash.now.name}, `));
      expect(host.status()).toMatch(/\nChange the spark plug\n/); // the job's guide under it
      for (let s = 0; s < host.params.flashSeconds - 1e-9; s += 0.25) t.bench.update(0.25); // a second each
    }
    expect(names).toEqual(['plug cap', 'spark plug']); // the parts the job works on, in its order
    expect(host.flash.now.name, 'round again').toBe(names[0]);
    expect(host.flash.parts.find((p) => p.name === 'plug cap')).toMatchObject({ reached: false, landsOn: 'the vehicle' });
    expect(host.materials.missed, 'no look made in play: the pool had its spares').toBe(0);
    expect(host.debugFlash(true)).toBe('the flash is off');
    expect(host.flash.ball.parent).toBeNull();
    expect(host.status()).toMatch(/^Change the spark plug\n/);
    // From in front of the quad, with the cap's ball moved off it: the look lands on something else (the valve adjusters' ball, on the way).
    expect(host.debugAim('the plug cap')).toMatch(/^looking at the plug cap, \d+\.\d\d m off, its reach 2\.2 m: the look lands on the (vehicle|valve adjusters)$/);
    const toward = t.game.camera.position.clone().sub(middleOfCap(t)).normalize().negate();
    expect(t.game.player.yaw).toBeCloseTo(Math.atan2(-toward.x, -toward.z), 6);
    expect(t.game.player.pitch).toBeCloseTo(Math.asin(toward.y), 6);
    expect(host.debugAim('crankshaft')).toMatch(/^aim at which part\? plugCap, plug, /);
  });

  /** The plug cap's drawn middle, where `byhand aim` looks: its meshes you see, not the unseen ball on it. */
  function middleOfCap(t) {
    const box = new THREE.Box3();
    t.unit.quad.model.updateMatrixWorld(true);
    t.unit.quad.model.getObjectByName('plugCap').traverse((o) => {
      if (!o.isMesh || !o.material.visible) return;
      o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); // each mesh alone: expandByObject would take in the ball under it
    });
    return box.getCenter(new THREE.Vector3());
  }

  it('with no job on, the three are on the parts the open toolbox offers', () => {
    const { t, interaction } = atBench();
    const host = t.bench.hand;
    const model = t.unit.quad.model;
    const cap = model.getObjectByName('plugCap');
    // A stand-in for the box's parts by the vehicle (yardPick.ts): one group on the cap with its ball, as YardPick.place puts it.
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    ball.position.copy(cap.worldToLocal(new THREE.Box3().setFromObject(cap).getCenter(new THREE.Vector3())));
    cap.add(ball);
    model.updateMatrixWorld(true);
    interaction.add({ target: ball, priority: 2, range: () => 2.2, prompt: () => 'Change the spark plug', feedback: 'own', interact: () => {} });
    t.game.yardPick = { unit: { label: 'Farm 300', quad: { model } }, groups: [{ part: 'plugCap', name: 'plug cap', node: cap, at: null }], proxies: [ball] };
    expect(host.debugTargets()).toMatch(/^The open toolbox's parts on the Farm 300: 1 part it works on, a look reaches 1\nthe plug cap: a look reaches it/);
    expect(host.debugFlash()).toMatch(/^flashing 1 part in turn \(The open toolbox's parts on the Farm 300\), 0 of them red/);
    expect(host.status()).toBe('Flash 1 of 1: the plug cap, a look reaches it');
    host.debugFlash(true);
    expect(host.debugAim('plug cap')).toMatch(/: the look focuses it$/);
  });
});

describe('a look that just misses a part takes the part, not the vehicle (#2118)', () => {
  let Interaction;
  let offAim;
  let offReport;
  let placesToStand;
  let middleOf;
  let unitPrompt;
  let unitPress;
  beforeAll(async () => {
    ({ Interaction } = await import('../src/interaction/interaction.ts'));
    ({ offAim, offReport, placesToStand, middleOf } = await import('../src/workshop/partReach.ts'));
    ({ unitPrompt, unitPress } = await import('../src/interaction/unitPrompt.ts'));
  });

  /** The Farm 300 at the bench with the plug change begun, the real Interaction choosing, and the vehicle's own target with its real prompt and E. */
  function plugChange() {
    const t = setup();
    const interaction = new Interaction();
    const add = interaction.add.bind(interaction);
    interaction.add = (item) => (t.items.push(item), add(item));
    t.game.interaction = interaction;
    const model = t.unit.quad.model;
    const foot = new THREE.Box3().setFromObject(model).min.y;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.45, 2.2), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = foot + 1.45 / 2;
    model.add(proxy);
    model.updateMatrixWorld(true);
    t.unit.quad.proxy = proxy;
    // E on a vehicle as unitPrompt.ts reads the game: nothing in your hands, nobody on it, the seat on.
    const seat = { prompt: null, pressed: false };
    const g = {
      bench: t.bench, player: { ...t.game.player, mount: vi.fn() }, leads: { held: false, ends: [] }, winch: null, towRope: { state: 'stowed' },
      bigs: { of: () => null, cabs: () => [], carriedChain: () => null, chainOn: () => null }, hose: { held: false }, toolbox: { held: false },
      tools: {
        seatPrompt: () => seat.prompt, bonnetPrompt: () => null, bedPrompt: () => null, seatOffPrompt: () => null, stickKey: () => 'Dipstick', tankKey: () => 'Tank',
        pressAtSeat: () => (seat.prompt ? (seat.pressed = true) : false), pressAtBonnet: () => false, pressAtBed: () => false,
      },
      power: { heldBattery: () => null }, coolantBottle: { held: false }, antiGelBottle: { held: false }, can: { held: false }, units: [t.unit],
      herDriving: () => null, herOnBack: () => null, herAtTheFront: () => null, sulkerIn: () => null, tooFastToMount: () => false, audioHub: { useCue: vi.fn() },
      interaction, camera: t.game.camera, bigsOf: () => null, herOn: () => null, handsFull: false,
    };
    Object.assign(t.unit.quad, { engine: { params: {} }, fuel: { params: {} }, bog: { stuck: false }, isTipped: false, hasPillion: true });
    const vehicle = interaction.add({ unit: t.unit, target: proxy, prompt: () => unitPrompt(g, t.unit), feedback: 'own', interact: () => unitPress(g, t.unit) });
    Object.assign(t.game.player, { position: new THREE.Vector3(0, foot, 2), params: { interactRange: 3.2, eyeHeight: 1.62 } });
    t.bench.begin('plug');
    t.bench.update(0.1);
    return { t, g, seat, interaction, vehicle, model };
  }

  /** Where you'd stand for part `key` (the nearest place, as #2117's report stands) and the middle of what you look at on it. */
  function standFor(u, key) {
    const host = u.t.bench.hand;
    const set = host.targetSet();
    const part = set.parts.find((p) => p.key === key);
    const at = middleOf(part, set.parts);
    const [stand] = placesToStand(at, u.model, { reach: part.item.range(), eyeHeight: 1.62 });
    return { at, eye: stand.eye, item: part.item };
  }

  const look = (u, eye, to) => u.interaction.update({ getViewRay: (r) => r.set(eye, to.clone().sub(eye).normalize()) }, 3.2);

  it('a look 3 degrees off the plug cap, from where you would stand, focuses the cap, each way round it', () => {
    const u = plugChange();
    const { at, eye, item } = standFor(u, 'plugCap');
    for (let k = 0; k < 8; k++) expect(look(u, eye, offAim(eye, at, 3, k))?.prompt(), `way ${k}`).toEqual({ action: 'Pull the plug cap off', hold: false });
    expect(look(u, eye, offAim(eye, at, 3, 0))).toBe(item);
  });

  it('holds at both ends of the reach, 0.6 m and 2.2 m off, and not at 10 degrees, where the vehicle is what the look is on', () => {
    const u = plugChange();
    const { at, eye, item } = standFor(u, 'plugCap');
    const way = eye.clone().sub(at).normalize();
    for (const far of [0.6, 2.2]) {
      const from = at.clone().addScaledVector(way, far);
      for (let k = 0; k < 8; k++) expect(look(u, from, offAim(from, at, 3, k)), `${far} m, way ${k}`).toBe(item);
    }
    expect(look(u, eye, offAim(eye, at, 10, 0))).toBe(u.vehicle);
  });

  it("#2117's report for the plug change, each part looked at 3 degrees off at its own step, has no part's look landing on the vehicle", () => {
    const u = plugChange();
    const host = u.t.bench.hand;
    const report = () => {
      const set = host.targetSet();
      return offReport(set.parts.filter((p) => p.uses), host.reachWorld(set.model), 3);
    };
    const first = report();
    expect(first.map((l) => l.key)).toEqual(['plugCap', 'plug']);
    for (const l of first) expect(l.misses['the vehicle'] ?? 0, l.name).toBe(0);
    expect(first[0]).toMatchObject({ hits: 8, looks: 8 }); // the cap, the step's part
    expect(first[1].misses).toEqual({ 'the plug cap': 8 }); // the plug, under the cap that has to come off first
    u.t.itemFor('plugCap').interact(); // the cap off: now the plug is the step's
    u.t.bench.update(0.1);
    const plug = report().find((l) => l.key === 'plug');
    expect(plug).toMatchObject({ hits: 8, looks: 8, misses: {} });
  });

  it("of two parts whose cones take the look, the step's part wins: the cap, with the plug's ball inside it, then the plug once the cap is off", () => {
    const u = plugChange();
    const { at, eye } = standFor(u, 'plugCap');
    const plugItem = u.t.itemFor('plug');
    expect(plugItem.isAvailable()).toBe(true); // its ball is there to be looked at under the cap
    expect(look(u, eye, at)).toBe(u.t.itemFor('plugCap'));
    u.t.itemFor('plugCap').interact();
    u.t.bench.update(0.1);
    expect(look(u, eye, offAim(eye, at, 3, 2))).toBe(plugItem);
  });

  it("with a job on, the vehicle's prompt offers no ride and E on it does nothing; its seat still comes off, and B looking at it stops the job", () => {
    const u = plugChange();
    expect(u.vehicle.prompt()).toEqual({ info: 'The farm300: a job by hand is on', keys: [['B', 'Stop the job']] });
    expect(JSON.stringify(u.vehicle.prompt())).not.toMatch(/Ride|Sit/);
    u.vehicle.interact();
    expect(u.g.player.mount).not.toHaveBeenCalled();
    expect(u.t.bench.hand.active).toBe(true);
    u.seat.prompt = 'Take the seat off';
    expect(u.vehicle.prompt()).toBe('Take the seat off');
    u.vehicle.interact();
    expect(u.seat.pressed).toBe(true);
    u.seat.prompt = null;
    // B, looking at the vehicle, stops the job: then it can be ridden.
    u.interaction.focused = u.vehicle;
    u.t.game.input.wasPressed = (code) => code === 'KeyB';
    u.t.bench.update(1 / 60);
    u.t.game.input.wasPressed = () => false;
    expect(u.t.bench.hand.active).toBe(false);
    expect(u.t.game.hud.toast).toHaveBeenLastCalledWith('Bench work stopped');
    expect(u.vehicle.prompt()).toMatchObject({ action: 'Ride the farm300' });
  });

  it('B looking at a part, not the vehicle, does not stop the job', () => {
    const u = plugChange();
    u.interaction.focused = u.t.itemFor('plugCap');
    u.t.game.input.wasPressed = (code) => code === 'KeyB';
    u.t.bench.update(1 / 60);
    expect(u.t.bench.hand.active).toBe(true);
  });

  it("the step's part is glowing from 6 m, and only it, drawn over the tank but not through a wall: the head and barrel and the cutaway wait until you are stood at it", () => {
    const u = plugChange();
    const host = u.t.bench.hand;
    const cap = u.model.getObjectByName('plugCap');
    const at = cap.getWorldPosition(new THREE.Vector3());
    u.t.game.camera.position.copy(at).add(new THREE.Vector3(0, 0.5, 6).setLength(6));
    u.t.game.camera.updateMatrixWorld(true);
    u.t.bench.update(0.1);
    expect(host.stepDistance()).toBeCloseTo(6, 5);
    expect(host.near()).toBe(false);
    expect(host.glowing).toEqual([cap]);
    expect([...host.xrayed.keys()]).toEqual([cap]); // nothing else drawn over the tank
    expect(host.faded.size, 'nothing cut away').toBe(0);
    expect(cap.material.depthTest, 'the cap drawn over the tank it sits under').toBe(false);
    // A building round the quad with you outside it (the barn, from the yard): the cap glows where it is, not through the wall.
    u.t.game.world.sightBuildings = [{ minX: at.x - 2, maxX: at.x + 2, minZ: at.z - 2, maxZ: at.z + 2 }];
    u.t.bench.update(0.1);
    expect(host.glowing).toEqual([cap]);
    expect(cap.material.depthTest, 'not through the wall').toBe(true);
    expect(cap.renderOrder).toBe(0);
    u.t.game.world.sightBuildings = [];
    u.t.bench.update(0.1);
    expect(cap.material.depthTest, 'over the tank again once the wall is gone').toBe(false);
    // Past `glowFrom` nothing glows; stood at it, the head and barrel draw over the tank as well.
    u.t.game.camera.position.copy(at).add(new THREE.Vector3(0, 0.5, 6).setLength(host.params.glowFrom + 0.5));
    u.t.game.camera.updateMatrixWorld(true);
    u.t.bench.update(0.1);
    expect(host.glowing).toEqual([]);
    u.t.game.camera.position.copy(at).add(new THREE.Vector3(0, 0.5, 6).setLength(1.5));
    u.t.game.camera.updateMatrixWorld(true);
    u.t.bench.update(0.1);
    expect(host.glowing).toEqual([cap]);
    const head = u.model.getObjectByName('cylinderHead');
    expect([...host.xrayed.keys()].some((m) => head.getObjectById(m.id)), 'the head drawn over the tank').toBe(true);
  });
});

describe("the Bruin's throttle stop, on its thumb throttle (#1878)", () => {
  let Interaction;
  let placesToStand;
  let jobSpec;
  beforeAll(async () => {
    ({ Interaction } = await import('../src/interaction/interaction.ts'));
    ({ placesToStand } = await import('../src/workshop/partReach.ts'));
    ({ jobSpec } = await import('../src/workshop/handJob.ts'));
  });

  /**
   * The Bruin at the bench with "Wind the throttle stop out" begun by hand, the real Interaction choosing and the vehicle's own target round
   * it, and you stood at its bars: the nearest place to stand to its thumb throttle's housing (as #2117's report stands), looking from there.
   */
  function stopOut() {
    const t = setup('bruin', quadModelOf('bruin'));
    const interaction = new Interaction();
    const add = interaction.add.bind(interaction);
    interaction.add = (item) => (t.items.push(item), add(item));
    t.game.interaction = interaction;
    const model = t.unit.quad.model;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.45, 2.2), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = new THREE.Box3().setFromObject(model).min.y + 1.45 / 2;
    model.add(proxy);
    model.updateMatrixWorld(true);
    const vehicle = interaction.add({ unit: t.unit, target: proxy, prompt: () => 'Ride the Bruin', feedback: 'own', interact: () => {} });
    t.bench.hand.start(t.unit, new BenchJob('stopOut', t.bench.params), jobSpec('bruin', 'stopOut'));
    t.bench.update(0.1);
    const housing = new THREE.Box3().setFromObject(model.getObjectByName('thumbHousing')).getCenter(new THREE.Vector3());
    const [stand] = placesToStand(housing, model, { reach: 2.2, eyeHeight: 1.62 });
    const look = (to) => interaction.update({ getViewRay: (r) => r.set(stand.eye, to.clone().sub(stand.eye).normalize()) }, 3.2);
    const ball = (key) => t.bench.hand.proxies[key].getWorldPosition(new THREE.Vector3());
    return { t, vehicle, housing, look, ball };
  }

  it('with the 10 mm spanner in your hands, a look from where you stand at the bars at the throttle housing takes the locknut', () => {
    const u = stopOut();
    u.t.kit.takeOut('spanner10');
    expect(u.t.bench.hand.hand.act).toMatchObject({ with: 'spanner10', on: 'stopNut' });
    expect(u.look(u.housing)).toBe(u.t.itemFor('stopNut'));
    expect(u.look(u.ball('stopNut'))).toBe(u.t.itemFor('stopNut'));
  });

  it('the locknut and the stop screw are both at the housing, not along the cable, and more than a target apart', () => {
    const u = stopOut();
    const radius = u.t.bench.hand.proxyShape.parameters.radius;
    expect(u.ball('stopNut').distanceTo(u.ball('stopScrew'))).toBeGreaterThan(radius); // so neither is more than half inside the other
    for (const key of ['stopNut', 'stopScrew']) expect(u.ball(key).distanceTo(u.housing), key).toBeLessThan(0.1);
  });

  it('is done from the locknut to the locknut, each step with its own tool on its own part, looked at from where you stand at the bars', () => {
    const u = stopOut();
    const host = u.t.bench.hand;
    const done = [];
    for (let guard = 0; host.active && guard < 6; guard++) {
      const a = host.hand.act;
      done.push(`${a.with} on ${a.on}`);
      u.t.kit.takeOut(a.with);
      expect(u.look(u.ball(a.on)), a.on).toBe(u.t.itemFor(a.on));
      useOn(u.t, a.on, host.hand.step.kind === 'turn' ? 1 : 0.8);
      u.t.kit.putInBox();
    }
    expect(done).toEqual(['spanner10 on stopNut', 'flatScrewdriver on stopScrew', 'spanner10 on stopNut']);
    expect(host.active).toBe(false);
    expect(u.t.game.notebook.note).toHaveBeenCalledWith(u.t.unit, { kind: 'job', job: 'stopOut', botched: false }, { by: 'you' });
  });
});

describe('the toolbox at the bench while a job by hand is on (#1860, #2188)', () => {
  // #1860 had the box stand open through a job begun at the bench, its tools in the trays; since #2188 it stands shut there, its tools hung
  // on the board over it, and they go into its trays when it is picked up.
  it('stands shut from the job starting, a tool comes off the board, and its tools go in its trays when it is picked up and hang again when it is back', async () => {
    const { LAYOUT } = await import('../src/world/layout.ts');
    const { Toolbox } = await import('../src/items/toolbox.ts');
    const { ToolBoard } = await import('../src/workshop/toolBoard.ts');
    const { DEFAULT_LOST_PARAMS } = await import('../src/items/lostThings.ts');
    const t = setup();
    const g = t.game;
    g.world = { layout: LAYOUT, heightAt: () => 0 };
    Object.assign(g.player, { position: new THREE.Vector3(LAYOUT.bench.x, 0, LAYOUT.bench.z + 1), yaw: 0 });
    Object.assign(g, { grassCoverAt: () => 0, lost: { p: { ...DEFAULT_LOST_PARAMS } }, bench: t.bench });
    g.toolbox = new Toolbox({ scene: g.scene, world: g.world, position: new THREE.Vector3(LAYOUT.toolbox.x, 0.92, LAYOUT.toolbox.z) });
    Object.defineProperty(g, 'handsFull', { get: () => !!g.toolBoard?.held || g.toolbox.held });
    g.toolBoard = new ToolBoard(g);
    const tb = g.toolBoard;
    const settle = () => {
      for (let i = 0; i < 60; i++) tb.update(1 / 30);
    };
    const take = () => t.items.find((i) => i.isAvailable?.() && i.prompt() === 'Take the flat screwdriver down');
    const onBoard = () => tb.models.flatScrewdriver.parent === tb.board;
    expect(t.bench.toolboxHere()).toBe(true);
    t.bench.unit = t.unit; // the menu open on the Farm 300: the box stands shut beside it, its tools on the board
    settle();
    expect(g.toolbox.open).toBe(0);
    expect(onBoard()).toBe(true);
    t.bench.begin('plug');
    expect(t.bench.isOpen, 'the menu closed').toBe(false);
    expect(t.bench.hand.active).toBe(true);
    settle();
    expect(g.toolbox.open, 'shut through the job by hand').toBe(0);
    expect(tb.shutForJob(), 'and it says so').toBe(true);
    expect(take(), 'a tool on the board to take').toBeTruthy();
    take().interact();
    expect(tb.kit.held()).toBe('flatScrewdriver');
    tb.hangUp();
    expect(onBoard(), 'hung back on its place').toBe(true);
    t.bench.hand.stop(); // left
    settle();
    expect(g.toolbox.open, 'the job left and the menu closed: shut').toBe(0);
    expect(tb.shutForJob()).toBe(false);
    t.bench.unit = t.unit;
    t.bench.begin('plug');
    settle();
    g.toolbox.pickUp(g.camera); // picked up mid-job
    settle();
    expect(g.toolbox.open, 'picked up: shut').toBe(0);
    expect(tb.models.flatScrewdriver.parent?.userData?.boxSlot, 'in its tray').toBe('flatScrewdriver');
    expect(take()).toBeUndefined();
    g.toolbox.putDown(new THREE.Vector3(LAYOUT.toolbox.x, 0.92, LAYOUT.toolbox.z), 0);
    settle();
    expect(g.toolbox.open, 'back on the bench with the job still on').toBe(0);
    expect(onBoard(), 'its tools hung again').toBe(true);
    for (let i = 0; i < 20 && t.bench.hand.active; i++) t.bench.hand.debugStep(); // through to a clean plug, as byhand next does
    expect(t.bench.hand.active, 'the job finished').toBe(false);
    settle();
    expect(g.toolbox.open, 'the job finished and the menu closed: shut').toBe(0);
  });
});

describe('the console and the panel', () => {
  it('byhand next does each step right, through to a clean plug, and show puts the spanner on the plug', () => {
    const t = setup();
    expect(t.bench.hand.debugStep()).toBe('no job by hand under way');
    t.bench.begin('plug');
    t.game.toolBoard.models.plugSpanner = new THREE.Group();
    expect(t.bench.hand.debugShow()).toMatch(/done by hand/);
    t.bench.hand.debugStep();
    expect(t.bench.hand.debugShow()).toBe('the plug spanner is on the spark plug');
    expect(t.game.toolBoard.models.plugSpanner.parent).toBe(t.bench.hand.pose);
    expect(t.bench.hand.debugShow('hammer')).toMatch(/doesn't go on the plug/);
    for (let i = 0; i < 5 && t.bench.hand.active; i++) t.bench.hand.debugStep();
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.engine.fouling).toBe(0);
  });
});

describe('asking a girl for the tool', () => {
  const girl = (id, luck = stream(1, 'test')) => ({ character: { id }, voice: { say: vi.fn() }, chance: () => luck }); // her own streams: one of the test's

  it('Amy passes you the plug spanner when you ask, and Jess sometimes the wrong one', () => {
    const t = setup();
    t.bench.begin('plug');
    expect(t.bench.hand.wheelOptions(girl('amy'))).toEqual([]); // the cap is pulled by hand: nothing to ask for
    useOn(t, 'plugCap');
    const amy = girl('amy');
    const [ask] = t.bench.hand.wheelOptions(amy);
    expect(ask.label).toBe('Pass me the plug spanner');
    ask.run();
    expect(t.kit.held()).toBe('plugSpanner');
    expect(t.bench.hand.wheelOptions(amy)).toEqual([]); // your hands have a tool in them
    t.kit.putInBox();
    const jess = girl('jess', () => 0); // the joke, every time
    t.bench.hand.wheelOptions(jess)[0].run();
    expect(t.kit.held()).not.toBe('plugSpanner');
    expect(jess.voice.say).toHaveBeenCalledWith('prankGiggle', { force: true });
  });
});

// The workshop manual (#221) on a stand-in bench: the real WorkshopManual's methods over a book of the real chapters, without its model or
// screen, and the girls stood about at a distance from it.
async function withManual(t, { guide = true, girls = [] } = {}) {
  const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.ts');
  const manual = Object.assign(Object.create(WorkshopManual.prototype), {
    game: t.game,
    params: { turnRange: 6, olderBefore: 1990 },
    turnTo: stream(1, 'test'),
    guide,
    book: new ManualBook(QUAD_SPECS.map((s) => chapter(factsOf(s)))),
    turnedBy: null,
    model: { position: new THREE.Vector3(), userData: { paint: vi.fn() } },
    sideShown: false,
  });
  t.game.companions = girls.map(([id, distance, canRemark = true]) => ({
    character: { id },
    params: { ...DEFAULT_COMPANION_PARAMS, ...CHARACTERS.find((c) => c.id === id).params },
    root: { position: new THREE.Vector3(distance, 0, 0) },
    availability: () => ({ canRemark }),
    attend: vi.fn(),
    voice: { say: vi.fn(), onBench: vi.fn() },
  }));
  t.bench.manual = manual;
  return manual;
}

describe('the workshop manual at the bench', () => {
  it('Amy, by the bench, has the page open at the job before you ask', async () => {
    const t = setup();
    const manual = await withManual(t, { girls: [['amy', 2]] });
    expect(manual.book.page).toBeNull(); // lying open at its contents
    t.bench.begin('plug');
    expect(manual.book.isAt('farm300', 'plug')).toBe(true);
    expect(manual.turnedBy).toBe('amy');
    expect(t.game.companions[0].attend).toHaveBeenCalled(); // she looks down at it
    expect(manual.model.userData.paint).toHaveBeenCalled(); // and the book on the bench shows the page
  });

  it('Jess never does, and Amy not from across the farm', async () => {
    const t = setup();
    const manual = await withManual(t, { girls: [['jess', 1], ['amy', 30]] });
    t.bench.begin('plug');
    expect(manual.book.page).toBeNull();
    expect(manual.turnedBy).toBeNull();
  });

  it('with the steps on the card off, a job by hand names no step, says where to read it, and picks out no part', async () => {
    const t = setup();
    await withManual(t, { guide: false });
    t.bench.begin('plug');
    const status = t.bench.hand.status();
    expect(status).toBe('Change the spark plug\nStep 1 of 5: it is in the workshop manual');
    expect(status).not.toMatch(/Pull the plug cap off|left of the cylinder head/);
    expect(t.itemFor('plugCap').prompt()).toEqual({ action: 'Take hold of the plug cap', hold: false });
    t.bench.update(0.1);
    expect(t.bench.hand.glowing).toEqual([]);
    useOn(t, 'plugCap'); // the steps still go as they did
    t.kit.takeOut('plugSpanner');
    expect(t.itemFor('plug').prompt()).toMatchObject({ action: 'Put the plug spanner on the spark plug', hold: true });
  });

  it('with the steps on the card off, the card shows only how far through it is, and the manual beside it is where the steps are', async () => {
    const t = setup('carbQuad');
    const manual = await withManual(t, { guide: false });
    const el = () => ({ style: {}, innerHTML: '', textContent: '', classList: { toggle: vi.fn() } });
    Object.assign(t.bench, { el: el(), titleEl: el(), bodyEl: el(), holdEl: el(), fillEl: el(), windowEl: el(), keysEl: el(), manualEl: el() });
    t.unit.model = 'farm300';
    t.game.toolBoard.toHand = () => true;
    t.bench.job = new BenchJob('carb', DEFAULT_BENCH_PARAMS, t.game.spares);
    Bench.prototype.render.call(t.bench);
    for (const s of t.bench.job.def.steps) expect(t.bench.bodyEl.innerHTML).not.toContain(s.text);
    expect(t.bench.bodyEl.innerHTML).toContain('Clean the carb: step 1 of 5');
    expect(t.bench.manualEl.style.display).toBe('block');
    expect(t.bench.manualEl.innerHTML).toContain('turn it to the job'); // the book is at its contents
    manual.book.openAt('farm300', 'carb');
    Bench.prototype.render.call(t.bench);
    for (const s of t.bench.job.def.steps) expect(t.bench.manualEl.innerHTML).toContain(s.text);
    manual.setGuide(true); // and back on, the card lists them again
    Bench.prototype.render.call(t.bench);
    for (const s of t.bench.job.def.steps) expect(t.bench.bodyEl.innerHTML).toContain(s.text);
  });

  it('the bench menu has the switch at its foot, and E on it turns the steps off and on again', async () => {
    const t = setup();
    const manual = await withManual(t);
    Object.assign(t.bench, { kindsFor: () => ['plug', 'carb'], servicePlanFor: () => [], otherUnit: () => null });
    const rows = Bench.prototype.rowsFor.call(t.bench, t.unit);
    expect(rows.at(-1)).toEqual({ guide: true });
    t.bench.pressRow(rows.at(-1));
    expect(manual.guide).toBe(false);
    t.bench.pressRow(rows.at(-1));
    expect(manual.guide).toBe(true);
  });
});

// Pointing at the right part (#222): every part the Farm 300's spec names is on its real model, and can be pointed at while a job is on.
describe('pointing at the right part on the quad', () => {
  it('names the part you point at in the prompt, every one of them, and E on one the job is not on does nothing', () => {
    const t = setup();
    t.bench.begin('plug');
    const host = t.bench.hand;
    for (const key of ['plugCap', 'plug', 'drainPlug', 'tappetCovers']) expect(t.itemFor(key), key).toBeTruthy();
    const name = (key) => host.hand.spec.parts[key].name;
    expect(t.itemFor('drainPlug').prompt()).toEqual({ info: 'The drain plug: not part of this job', keys: [] });
    expect(t.itemFor('tappetCovers').prompt().info).toContain('tappet covers');
    expect(t.itemFor('plugCap').prompt().action).toContain(name('plugCap'));
    t.kit.takeOut('plugSpanner');
    expect(t.itemFor('drainPlug').prompt().info).toContain('drain plug'); // with a tool in your hands too
    t.itemFor('drainPlug').interact();
    t.itemFor('tappetCovers').interact();
    expect(t.game.hud.toast).not.toHaveBeenCalled();
    expect(host.hand.step.id).toBe('lead');
    expect(t.game.audioHub.useCue).not.toHaveBeenCalled();
  });

  it('the battery terminals and the air box clips are there to point at only once the seat is off', () => {
    const t = setup();
    t.bench.begin('plug');
    const host = t.bench.hand;
    expect(t.itemFor('batteryTerminals')).toBeUndefined(); // under the seat, not built until it first comes off
    liftSeat(t.unit.quad.model, 1);
    t.bench.update(0.6);
    for (const key of ['batteryTerminals', 'airBoxClips']) {
      expect(t.itemFor(key).isAvailable(), key).toBe(true);
      expect(t.itemFor(key).prompt().info).toContain(host.hand.spec.parts[key].name);
    }
    liftSeat(t.unit.quad.model, 0);
    expect(t.itemFor('batteryTerminals').isAvailable()).toBe(false);
  });

  it("a part found on one quad's job isn't there to point at on the next one's until its own is found", () => {
    const t = setup();
    t.bench.begin('plug');
    liftSeat(t.unit.quad.model, 1);
    t.bench.update(0.6);
    expect(t.itemFor('batteryTerminals').isAvailable()).toBe(true);
    t.bench.hand.stop();
    const other = { ...t.unit, quad: { ...t.unit.quad, model: farm300Model() } }; // a second Farm 300, its seat never off
    t.bench.hand.start(other, new BenchJob('plug', DEFAULT_BENCH_PARAMS, t.shelf), t.bench.hand.specFor(other, 'plug'));
    expect(t.itemFor('batteryTerminals').isAvailable()).toBe(false);
    expect(t.itemFor('plug').isAvailable()).toBe(true);
  });

  it('names the spark plug even at the step whose words do not', () => {
    const t = setup();
    t.bench.begin('plug');
    for (let i = 0; i < 2; i++) t.bench.hand.debugStep();
    t.itemFor('plug').interact(); // the old plug laid on the bench
    useOn(t, 'plug'); // the new one in
    expect(t.bench.hand.hand.step.id).toBe('tight');
    expect(t.itemFor('plug').prompt().info).toBe('Nip it up with the spanner: snug, not tight (the spark plug): it wants the plug spanner');
    t.kit.takeOut('plugSpanner');
    expect(t.itemFor('plug').prompt().action).toBe('Nip it up with the spanner: snug, not tight (the spark plug)');
  });

  it('only the parts the job works on draw over the bodywork', () => {
    const t = setup();
    t.bench.begin('plug');
    t.game.camera.position.copy(t.bench.hand.nodes.plug.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0.5, 0.5));
    t.game.camera.updateMatrixWorld(true);
    t.bench.update(1 / 60);
    const xrayed = [...t.bench.hand.xrayed.keys()];
    expect(xrayed.length).toBeGreaterThan(0);
    for (const key of ['drainPlug', 'tappetCovers']) expect(xrayed.some((m) => t.bench.hand.nodes[key].getObjectById(m.id))).toBe(false);
  });

  it('every quad names the parts it has where a job can find them', () => {
    for (const [id, want, not] of [['farm300', ['plugCap', 'plugSeat', 'drainPlug', 'tappetCovers'], ['chainAdjuster']], ['hornet', ['plugCap', 'plugSeat', 'drainPlug', 'chainAdjuster'], ['tappetCovers']], ['adder', ['plugCap', 'plugSeat', 'drainPlug', 'chainAdjuster'], ['tappetCovers']]]) {
      const model = quadModelOf(id);
      for (const n of want) expect(model.getObjectByName(n), `${id} ${n}`).toBeTruthy();
      for (const n of not) expect(model.getObjectByName(n), `${id} ${n}`).toBeUndefined();
      liftSeat(model, 1);
      for (const n of ['batteryTerminals', 'airBoxClips']) expect(model.getObjectByName(n), `${id} ${n}`).toBeTruthy();
    }
  });
});


// Ignition by hand on every vehicle (#1458), with each vehicle's real model: the parts its spec names are on it, the cap comes off, the
// plug sits in its seat, a car's four are done in turn under its lifted bonnet, the old bike's magneto cover comes off and goes back.
describe('ignition by hand on every vehicle (#1458)', () => {
  let models;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    models = Object.fromEntries((await buildAllModels()).map((m) => [m.id, m.model]));
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  }, 120000);

  /** Does a step on part `key` with `tool` in your hands (null for none), holding E for `seconds`, and puts the tool back. */
  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group(); // the tool's model, to sit on the part while it turns
    expect(t.itemFor(key).isAvailable(), `${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }

  /** One plug changed through the parts on the model, the old one laid on the bench when it is held up. */
  function onePlug(t) {
    step(t, 'plugCap');
    step(t, 'plug', 'plugSpanner', 1.2);
    if (t.bench.held) t.itemFor('plug').interact();
    step(t, 'plug');
    step(t, 'plug', 'plugSpanner', 0.9);
  }

  it("every vehicle's plug is changed on its own model, each of a car's four in turn, and everything is put back after", async () => {
    const { JOB_SPECS } = await import('../src/workshop/handJob.ts');
    const { poseBonnet } = await import('../src/vehicle/engineBay.ts');
    for (const id of Object.keys(JOB_SPECS).filter((k) => JOB_SPECS[k].jobs.plug)) {
      const model = models[id];
      poseBonnet(model, 1); // a car's plugs are under its bonnet
      model.updateMatrixWorld(true);
      const t = setup(id, model);
      t.shelf.n.plug = 8;
      t.bench.begin('plug');
      expect(t.bench.hand.active, id).toBe(true);
      const rounds = JOB_SPECS[id].rounds?.length ?? 1;
      const caps = [];
      for (let r = 0; r < rounds; r++) {
        const cap = t.bench.hand.nodes.plugCap;
        expect(cap?.name, `${id} plug ${r + 1}'s cap`).toBe(JOB_SPECS[id].rounds?.[r].plugCap.node ?? 'plugCap');
        const rest = [cap.position.clone(), cap.quaternion.clone()];
        caps.push([cap, rest]);
        step(t, 'plugCap');
        t.bench.update(0.05);
        const moved = cap.position.distanceTo(rest[0]) > 0.02 || cap.quaternion.angleTo(rest[1]) > 0.5;
        expect(moved, `${id}: the cap comes off`).toBe(true);
        expect(t.bench.hand.plug.parent, `${id}: the plug in its seat`).toBe(t.bench.hand.nodes.plug);
        step(t, 'plug', 'plugSpanner', 1.2);
        if (t.bench.held) t.itemFor('plug').interact();
        step(t, 'plug');
        step(t, 'plug', 'plugSpanner', 0.9);
        if (r < rounds - 1) {
          expect(t.bench.hand.active, id).toBe(true);
          expect(cap.position.distanceTo(rest[0]) + cap.quaternion.angleTo(rest[1]), `${id}: that cap back on`).toBe(0);
        }
      }
      expect(t.bench.hand.active, id).toBe(false);
      expect(t.shelf.n.plug, id).toBe(8 - rounds);
      expect(t.game.notebook.note).toHaveBeenCalledWith(t.unit, { kind: 'job', job: 'plug', botched: false }, { by: 'you' });
      for (const [cap, rest] of caps) expect(cap.position.distanceTo(rest[0]) + cap.quaternion.angleTo(rest[1]), `${id}: every cap back on`).toBe(0);
      expect(t.bench.hand.plug?.parent ?? null, id).toBeNull();
    }
  });

  it("a car's plugs can't be got at with its bonnet shut, and the cap swings off about its lead's joint", async () => {
    const { poseBonnet } = await import('../src/vehicle/engineBay.ts');
    const model = models.finch;
    poseBonnet(model, 0);
    const t = setup('finch', model);
    t.bench.begin('plug');
    expect(t.itemFor('plugCap').isAvailable()).toBe(false);
    poseBonnet(model, 1);
    expect(t.itemFor('plugCap').isAvailable()).toBe(true);
    const cap = t.bench.hand.nodes.plugCap;
    const joint = cap.position.clone();
    step(t, 'plugCap');
    expect(cap.position.equals(joint)).toBe(true); // the lead stays joined
    expect(cap.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0.9, 2);
    t.bench.hand.stop();
    expect(cap.quaternion.angleTo(new THREE.Quaternion())).toBe(0);
  });

  it("the Griffin's engine cover is lifted off while its plugs are changed, and goes back after", async () => {
    const { poseBonnet } = await import('../src/vehicle/engineBay.ts');
    const model = models.griffin;
    poseBonnet(model, 1);
    const cover = model.getObjectByName('engineCover');
    expect(cover.visible).toBe(true);
    const t = setup('griffin', model);
    t.bench.begin('plug');
    expect(cover.visible).toBe(false);
    expect(t.itemFor('plugCap').isAvailable()).toBe(true);
    t.bench.hand.stop();
    expect(cover.visible).toBe(true);
  });

  it("the old bike's points: the magneto cover comes off with the flat screwdriver, the file and the gauge on the points, the cover back on", () => {
    const model = models.plover;
    const t = setup('plover', model);
    t.unit.engine.fouling = 0;
    t.bench.begin('points');
    expect(t.bench.hand.active).toBe(true);
    const cover = model.getObjectByName('magnetoCover');
    expect(t.itemFor('points').prompt()).toEqual({ action: 'Take hold of the points' }); // not its step yet
    expect(t.itemFor('pointsCover').prompt()).toMatchObject({ info: 'Undo its screws and take the magneto cover off: it wants the flat screwdriver' });
    t.kit.takeOut('crossScrewdriver');
    t.itemFor('pointsCover').interact();
    expect(t.game.hud.toast).toHaveBeenLastCalledWith("The cross-head screwdriver cams out of the magneto cover's screws");
    expect(t.game.audioHub.useCue).toHaveBeenCalledWith('slip');
    expect(cover.visible).toBe(true);
    t.kit.putInBox();
    step(t, 'pointsCover', 'flatScrewdriver');
    expect(cover.visible).toBe(false);
    cover.visible = true; // the far-detail pass shows a vehicle's small parts again as you come near (world/farDetail.ts)
    t.bench.update(1 / 60);
    expect(cover.visible).toBe(false); // and the cover that is off stays off
    expect(t.itemFor('pointsCover').isAvailable()).toBe(false); // nothing to point at where it was, until it goes back
    step(t, 'points', 'pointsFile', 1.1);
    step(t, 'points', 'feelerGauge', 0.9);
    expect(t.itemFor('pointsCover').isAvailable()).toBe(true); // its step now: you point where it goes
    step(t, 'pointsCover', 'flatScrewdriver');
    expect(t.bench.hand.active).toBe(false);
    expect(cover.visible).toBe(true);
    expect(t.game.notebook.note).toHaveBeenCalledWith(t.unit, { kind: 'job', job: 'points', botched: false }, { by: 'you' });
  });

  it("no rust patch lands on the old bike's magneto cover or its points, to be left floating when the cover comes off", async () => {
    const { bodyMeshes } = await import('../src/vehicle/rustyDamage.ts');
    const names = bodyMeshes(models.plover).map((m) => m.name);
    expect(names).not.toContain('magnetoCover');
    expect(names.filter((n) => n.startsWith('points'))).toEqual([]);
    expect(names).toContain('crankcase'); // the rest of the bike still takes them
  });

  it('forcing the feeler gauge says so and botches the points', () => {
    const t = setup('plover', models.plover);
    t.bench.begin('points');
    step(t, 'pointsCover', 'flatScrewdriver');
    step(t, 'points', 'pointsFile', 1.1);
    step(t, 'points', 'feelerGauge', 2);
    expect(t.game.hud.toast).toHaveBeenCalledWith("You forced the gauge and snapped a blade off it: the gap's opened too wide", 3);
    step(t, 'pointsCover', 'flatScrewdriver');
    expect(t.game.notebook.note).toHaveBeenCalledWith(t.unit, { kind: 'job', job: 'points', botched: true }, { by: 'you' });
  });

  it('started from the toolbox in the yard, the old plug goes in your pocket and only the box is to hand', async () => {
    const { BenchJob: Job } = await import('../src/workshop/benchJobs.ts');
    const { jobSpec } = await import('../src/workshop/handJob.ts');
    const t = setup('hornet', models.hornet);
    t.bench.hand.start(t.unit, new Job('plug', t.bench.params, t.game.spares), jobSpec('hornet', 'plug'), { yard: true });
    step(t, 'plugCap');
    step(t, 'plug', 'plugSpanner', 1.2);
    expect(t.itemFor('plug').prompt()).toMatchObject({ action: 'Put the old spark plug in your pocket' });
    t.itemFor('plug').interact();
    expect(t.bench.held).toBeNull();
    expect(t.bench.partModel).toBeNull(); // not laid on a bench
    expect(t.bench.laid).toBeNull();
    step(t, 'plug'); // the new one in: the next step wants the plug spanner
    const asked = vi.spyOn(t.kit, 'toHand');
    t.bench.hand.wheelOptions({ character: { id: 'amy' }, voice: { say: vi.fn() } });
    expect(asked).toHaveBeenCalledWith(false);
  });

  it("the toolbox's Change the spark plug starts the job by hand in the yard, wanting the plug spanner in the box and a new plug on the shelf", async () => {
    const { Workshop } = await import('../src/workshop/workshop.ts');
    const t = setup('hornet', models.hornet);
    const toasts = [];
    let why = null;
    t.shelf.has = (p) => t.shelf.count(p) > 0;
    const panel = Object.assign(Object.create(Workshop.prototype), {
      unit: t.unit,
      close: vi.fn(),
      game: { bench: t.bench, spares: t.shelf, hud: { toast: (m) => toasts.push(m) }, toolBoard: { panelWhyNot: (job) => (job === 'act:plugChange' ? why : null) } },
    });
    why = "This wants the plug spanner, and it isn't in the toolbox: it was left lying somewhere";
    panel.changePlug();
    expect(toasts).toEqual([why]);
    expect(t.bench.hand.active).toBe(false);
    why = null;
    t.shelf.n.plug = 0;
    panel.changePlug();
    expect(toasts.at(-1)).toBe('There is no new spark plug on the shelf: order one from the parts rack in the barn');
    expect(t.bench.hand.active).toBe(false);
    t.shelf.n.plug = 1;
    panel.changePlug();
    expect(panel.close).toHaveBeenCalled();
    expect(t.bench.hand.active).toBe(true);
    expect(t.bench.hand.yard).toBe(true);
    expect(t.bench.hand.hand.kind).toBe('plug');
    expect(panel.plugSpec({ model: 'crag' })).toBeNull(); // a diesel's toolbox has no plug to change
  });

  it("a car's plug change wants four new plugs on the shelf, at the bench and from the toolbox", async () => {
    const { Workshop } = await import('../src/workshop/workshop.ts');
    const t = setup('tor', models.tor);
    t.shelf.has = (p) => t.shelf.count(p) > 0;
    t.shelf.n.plug = 3;
    expect(t.bench.partFor('plug', t.unit)).toEqual({ part: 'plug', count: 4 });
    expect(t.bench.partOk('plug', t.unit)).toBe(false);
    const toasts = [];
    const panel = Object.assign(Object.create(Workshop.prototype), {
      unit: t.unit,
      close: vi.fn(),
      game: { bench: t.bench, spares: t.shelf, hud: { toast: (m) => toasts.push(m) }, toolBoard: { panelWhyNot: () => null } },
    });
    panel.changePlug();
    expect(toasts).toEqual(["It wants 4 new spark plugs and the shelf hasn't got them: order some from the parts rack in the barn"]);
    expect(t.bench.hand.active).toBe(false);
    t.shelf.n.plug = 4;
    expect(t.bench.partOk('plug', t.unit)).toBe(true);
    panel.changePlug();
    expect(t.bench.hand.active).toBe(true);
    expect(setup('hornet', models.hornet).bench.partFor('plug')).toEqual({ part: 'plug', count: 1 });
  });
});

describe('tyres by hand on every vehicle (#1459)', () => {
  let built;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    built = await buildAllModels();
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  }, 120000);

  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    expect(t.itemFor(key)?.isAvailable(), `${t.unit.id}: ${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }

  it("every vehicle's punctured wheel comes off, lies flat on the floor beside it for the tube, and goes back on", () => {
    for (const { id, model, layout } of built) {
      const i = layout.wheels.findIndex((w) => !w.outrigger && !(w.front ?? false));
      const t = setup(id, model);
      t.shelf.n.tube = 1;
      t.unit.quad.layout = layout;
      t.unit.quad.faults = { tyre: i, tyreWheels: [i], fix: vi.fn(), leave: vi.fn() };
      t.unit.quad.tyres = { level: vi.fn(), topUp: vi.fn(), tune: { stockPsi: 4 } };
      t.bench.begin('tyre');
      expect(t.bench.hand.active, id).toBe(true);
      const wheel = model.getObjectByName(layout.wheels[i].name);
      expect(t.bench.hand.status(), id).toContain(`the wheel, the ${layout.wheels.length > 2 && layout.wheels.filter((w) => !w.front).length > 1 ? '' : 'rear'}`);
      const ground = new THREE.Box3().setFromObject(wheel).min.y;
      const nut = t.bench.hand.hand.parts.wheelNuts ? 'wheelNuts' : 'axleNut';
      step(t, 'wheel'); // jacked up
      step(t, nut, 'socketSet', 1.1);
      t.bench.update(0.1);
      expect(wheel.visible, `${id}: off the hub`).toBe(false);
      const lying = t.bench.hand.lying;
      expect(lying?.parent, id).toBe(t.game.scene);
      expect(t.bench.hand.proxies.tyre.parent, `${id}: the tyre is worked on the floor`).toBe(lying);
      const box = new THREE.Box3().setFromObject(lying);
      expect(Math.abs(box.min.y - ground), `${id}: flat on the floor`).toBeLessThan(0.05);
      expect(box.max.y - box.min.y, `${id}: lying flat, not stood up`).toBeLessThan(t.bench.hand.wheelSize(wheel).r * 1.6); // its width, well under the 2r it stands
      const hub = wheel.getWorldPosition(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      expect(Math.abs(centre.x - hub.x), `${id}: beside the hub, not under the vehicle`).toBeGreaterThan(t.bench.hand.wheelSize(wheel).r);
      step(t, 'tyre', 'tyreLevers');
      expect(t.shelf.n.tube, id).toBe(0);
      step(t, nut, 'socketSet');
      expect(wheel.visible, `${id}: back on`).toBe(true);
      expect(t.bench.hand.lying, id).toBeNull();
      expect(t.bench.hand.proxies.valve.parent, id).toBe(wheel);
      step(t, 'valve', 'footPump', 1.2);
      expect(t.bench.hand.active, id).toBe(false);
      expect(t.unit.quad.faults.fix, id).toHaveBeenCalledWith('puncture');
      expect(t.game.scene.children.filter((o) => /^wheel_/.test(o.name)), id).toEqual([]);
    }
  });

  it('the guide names the fixture a step is done with, and the wheel it is on', () => {
    const { model, layout } = built.find((b) => b.id === 'farm300');
    const t = setup('farm300', model);
    t.unit.quad.layout = layout;
    t.unit.quad.faults = { wheelOf: { valveCore: 1 }, started: { valveCore: true }, tyreWheels: [0, 1, 2, 3] };
    t.bench.begin('valveCore');
    step(t, 'valve');
    step(t, 'valve', null, 1);
    expect(t.bench.hand.status()).toContain('the tyre valve, on the front right wheel, with the valve core tool');
  });
});

describe('the wheel on the floor (#1459, from the recheck)', () => {
  let built;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    built = await buildAllModels();
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  }, 120000);

  /** The Farm 300 or `id` with its rear left punctured, the job started and the wheel taken off; you stood at it, so it glows. */
  function wheelOff(id, scale = 1) {
    const { model, layout } = built.find((b) => b.id === id);
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const t = setup(id, model);
    t.shelf.n.tube = 1;
    t.unit.quad.layout = layout;
    t.unit.quad.faults = { tyre: 2, tyreWheels: [2], fix: vi.fn(), leave: vi.fn() };
    t.bench.begin('tyre');
    const wheel = model.getObjectByName('wheel_rl');
    t.game.camera.position.copy(wheel.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0.8, 0.5, 0));
    t.game.camera.updateMatrixWorld(true);
    const stock = [];
    wheel.traverse((o) => o.isMesh && o.material.visible !== false && stock.push(o.material)); // not the parts' proxies
    t.bench.update(0.1); // the wheel glows: its meshes on clones of their materials
    useOn(t, 'wheel');
    t.bench.update(0.1);
    t.kit.takeOut('socketSet');
    useOn(t, 'wheelNuts', 1.1);
    t.kit.putInBox();
    return { t, wheel, stock };
  }

  it("a scaled-down vehicle's wheel lies on the floor at its own size (the Asp's 0.65)", () => {
    const { t, wheel } = wheelOff('asp', 0.65);
    const lying = new THREE.Box3().setFromObject(t.bench.hand.lying);
    wheel.visible = true;
    const own = new THREE.Box3().setFromObject(wheel);
    expect(Math.abs(lying.min.y - own.min.y)).toBeLessThan(0.03); // on the floor, not sunk into it
    expect(lying.getSize(new THREE.Vector3()).x).toBeCloseTo(own.getSize(new THREE.Vector3()).y, 2); // as wide lying as it stood tall
    t.unit.quad.model.scale.setScalar(1); // the shared model back as built
  });

  it("the wheel on the floor has its own materials, not the hidden hub's glow", () => {
    const { t, stock } = wheelOff('farm300');
    t.bench.update(0.1); // the next step is on the hub's nuts: the hub glows, not the wheel on the floor
    const copied = [];
    t.bench.hand.lying.traverse((o) => o.isMesh && o.material.visible !== false && copied.push(t.bench.hand.xrayed.get(o) ?? o.material));
    expect(copied.length).toBeGreaterThan(0);
    copied.forEach((m, i) => expect(m, `mesh ${i}`).toBe(stock[i]));
  });
});

// The carb and the fuel by hand (#1460), on the Farm 300's real model with a stand-in parts washer standing in the barn.
describe('the carb and the fuel by hand, on the vehicle and at the parts washer (#1460)', () => {
  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key).isAvailable(), `${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }
  function withWasher() {
    const t = setup();
    const fixed = vi.fn();
    t.unit.quad.faults = { started: { carbGum: true, tapClog: true }, levels: { carbGum: 0.6, tapClog: 0.5 }, fix: fixed, leave: vi.fn() };
    const washer = new THREE.Group();
    washer.name = 'parts-washer';
    washer.position.set(2.65, 0, 0);
    washer.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.55), new THREE.MeshStandardMaterial()));
    t.game.scene.add(washer);
    t.game.scene.add(t.unit.quad.model);
    return { t, washer, fixed };
  }

  it('strip and dip: the carb comes off with the flat screwdriver, is soaked and blown through at the washer, and goes back on', () => {
    const { t, washer, fixed } = withWasher();
    t.bench.begin('degum');
    expect(t.bench.hand.active).toBe(true);
    const carb = t.unit.quad.model.getObjectByName('carb');
    expect(t.bench.hand.proxies.washer.parent).toBe(washer); // found in the barn, not on the quad
    expect(t.bench.hand.proxies.washer.position.y).toBeCloseTo(0.95); // at its sink
    t.itemFor('washer').interact();
    expect(t.game.hud.toast).toHaveBeenLastCalledWith('Take the carb off first');
    step(t, 'carb', 'flatScrewdriver', 1.1);
    expect(carb.visible).toBe(false); // off the engine
    expect(t.game.hud.toast).toHaveBeenLastCalledWith(expect.stringMatching(/^Looking it over: the jets are crusted/));
    t.bench.update(0.1);
    expect(t.bench.hand.glowing).toContain(washer.children[0]); // the washer glows where it stands: the guide is on it
    expect(washer.children[0].material.depthTest).toBe(true); // and never draws through the barn
    step(t, 'washer', null, 1.3);
    step(t, 'washer');
    expect(t.itemFor('carb').isAvailable()).toBe(true); // where it goes back
    step(t, 'carb', 'flatScrewdriver', 0.7);
    expect(t.bench.hand.active).toBe(false);
    expect(carb.visible).toBe(true);
    expect(fixed).toHaveBeenCalledWith('carbGum');
    expect(t.game.notebook.note).toHaveBeenCalledWith(t.unit, { kind: 'job', job: 'degum', botched: false }, { by: 'you' });
  });

  it('the fuel tap: off with the 13 mm spanner (the 10 mm slips on it), the gauze swilled at the washer, back on', () => {
    const { t, fixed } = withWasher();
    t.bench.begin('tap');
    const tap = t.unit.quad.model.getObjectByName('fuelTap');
    step(t, 'fuelTap');
    t.kit.takeOut('spanner10');
    t.itemFor('fuelTap').interact();
    expect(t.game.audioHub.useCue).toHaveBeenCalledWith('slip');
    t.itemFor('fuelTap').hold(0.05);
    t.bench.hand.handle(t.bench.hand.hand.release());
    t.kit.putInBox();
    expect(tap.visible).toBe(true);
    step(t, 'fuelTap', 'spanner13', 1);
    expect(tap.visible).toBe(false);
    step(t, 'washer', null, 1.1);
    step(t, 'fuelTap', 'spanner13');
    expect(t.bench.hand.active).toBe(false);
    expect(tap.visible).toBe(true);
    expect(fixed).toHaveBeenCalledWith('tapClog');
  });

  it('a float bowl screw done up too far says so in its own words at the end', () => {
    const { t } = withWasher();
    t.bench.begin('carb');
    expect(t.itemFor('airBoxClips')).toBeUndefined(); // the air box is under the seat
    liftSeat(t.unit.quad.model, 1);
    t.bench.update(0.6);
    step(t, 'airBoxClips');
    step(t, 'floatBowl', 'crossScrewdriver', 1.1);
    step(t, 'carb', null, 1.3);
    step(t, 'floatBowl');
    step(t, 'floatBowl', 'crossScrewdriver', 2);
    expect(t.bench.hand.active).toBe(false);
    expect(t.game.hud.toast).toHaveBeenCalledWith("The bowl's back on, but a screw's thread is stripped: it will weep fuel", 4);
  });
});

describe('topping up by hand at the bench (#1461)', () => {
  it('the engine oil: the dipstick out, a pour let go at "That is enough", a wait before dipping again, the cap on', () => {
    const t = setup();
    t.unit.quad.sump = { level: 0.4 };
    t.bench.begin('sump');
    expect(t.bench.hand.active).toBe(true);
    useOn(t, 'dipstick');
    const item = t.itemFor('dipstick');
    item.interact();
    for (let s = 0; s < 1; s += 1 / 60) {
      item.hold(1 / 60);
      t.bench.update(1 / 60);
    }
    expect(t.bench.hand.status()).toMatch(/That is enough: let go now$/); // poured by hand, not done up snug
    t.game.input.isDown = () => false;
    t.bench.update(1 / 60);
    t.game.input.isDown = () => true;
    useOn(t, 'dipstick');
    expect(t.game.hud.toast).toHaveBeenLastCalledWith('Give it a minute to settle before you dip it');
    for (let s = 0; s < 4.2; s += 0.1) t.bench.update(0.1); // the bench's frames count the wait, E held or not
    useOn(t, 'dipstick');
    useOn(t, 'dipstick');
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.quad.sump.level).toBe(1);
  });

  it("the coolant: the Bruin's radiator cap stays on while the engine is hot, as the coolant bottle's does", () => {
    const t = setup('bruin', quadModelOf('bruin'));
    Object.assign(t.unit.engine, { heat: 0.6, soak: 0.4, coolant: 0.5, coolantLeak: 0.3, thermostat: 0.5, coolantPuddle: 0, params: { strokes: 4, waterCooled: true } });
    t.bench.begin('coolant');
    t.bench.update(0.1);
    useOn(t, 'radiatorCap');
    expect(t.game.hud.toast).toHaveBeenLastCalledWith('It is too hot to open: let it cool first');
    expect(t.bench.hand.hand.step.id).toBe('cool');
    Object.assign(t.unit.engine, { heat: 0.1, soak: 0.1 });
    t.bench.update(0.1);
    useOn(t, 'radiatorCap');
    expect(t.bench.hand.hand.step.id).toBe('clip');
  });

  it("you are near the step's own part, not the first one found: the Yak's thermostat is 2 m from its radiator cap", () => {
    const model = new THREE.Group();
    const add = (name, z) => {
      const o = new THREE.Object3D();
      o.name = name;
      o.position.set(0, 0.6, z);
      model.add(o);
    };
    add('radiatorCap', 1.3);
    add('hoseClip', 1.27);
    add('thermostatHousing', -0.73);
    const t = setup('yak', model);
    Object.assign(t.unit.engine, { heat: 0, soak: 0, coolant: 0.5, coolantLeak: 0.3, thermostat: 0.5, coolantPuddle: 0, params: { waterCooled: true, runsOnDiesel: true } });
    t.bench.begin('coolant');
    const h = t.bench.hand.hand;
    h.use(null, 'radiatorCap');
    h.use('flatScrewdriver', 'hoseClip');
    for (let s = 0; s < 1; s += 1 / 60) h.update(1 / 60);
    h.release();
    expect(h.step.id).toBe('stat');
    t.game.camera.position.set(0, 1.6, -1.6); // stood behind the tipped bed, at the thermostat
    t.game.camera.updateMatrixWorld(true);
    expect(t.bench.hand.near()).toBe(true);
  });
});

describe('air in by hand at the bench (#1462)', () => {
  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key)?.isAvailable(), `${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }

  it("the Farm 300's filter: the seat off, the lid, the filter held up, washed and oiled at the washer, back in, the lid on", () => {
    const t = setup();
    const washer = new THREE.Group();
    washer.name = 'parts-washer';
    washer.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.55), new THREE.MeshStandardMaterial()));
    t.game.scene.add(washer, t.unit.quad.model);
    t.unit.quad.filter = { clog: 0.8, isClean: false };
    t.bench.begin('filter');
    expect(t.bench.hand.active).toBe(true);
    liftSeat(t.unit.quad.model, 1);
    t.bench.update(0.6);
    expect(t.bench.hand.status()).toMatch(/^Clean the air filter\nTake the airbox lid off: the air box clips, on the air box lid, under the seat/);
    step(t, 'airBoxClips');
    step(t, 'airFilter');
    expect(t.bench.held).toBeTruthy(); // held up to the light, as the menu's look step does
    expect(t.itemFor('washer').prompt()).toEqual({ action: 'Put the air filter in the parts washer', keys: [['B', 'Put it back in']] });
    t.itemFor('washer').interact();
    expect(t.bench.held).toBeNull();
    expect(t.bench.partModel).toBeNull(); // in the washer, not laid on the bench
    step(t, 'washer', null, 1);
    expect(t.bench.hand.status()).toMatch(/with the filter oil/);
    step(t, 'washer', null, 1.1);
    step(t, 'airFilter');
    step(t, 'airBoxClips');
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.quad.filter.clog).toBe(0);
  });

  it("the Tor's snorkel: the base bolted on with the 13 mm spanner, the pipe clipped up, the joint and the clamp done up, and it is on", async () => {
    const { Snorkel } = await import('../src/vehicle/snorkel.ts');
    const model = new THREE.Group();
    for (const [name, x, y, z] of [['snorkelBase', 0.7, 1, 1], ['snorkelJoint', 0.7, 1.1, 1], ['snorkelPipe', 0.7, 1.5, 1], ['snorkelClamp', -0.6, 0.9, 1.4]]) {
      const o = new THREE.Object3D();
      o.name = name;
      o.position.set(x, y, z);
      model.add(o);
    }
    const t = setup('tor', model);
    t.unit.quad.snorkel = new Snorkel(true);
    t.bench.begin('snorkel');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.1);
    step(t, 'snorkelBase', 'spanner13', 1.1);
    step(t, 'snorkelPipe');
    step(t, 'snorkelJoint', 'flatScrewdriver', 0.9);
    step(t, 'snorkelClamp', 'flatScrewdriver', 0.8);
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.quad.snorkel).toMatchObject({ fitted: true, seal: 1 });
  });
});

describe('the air filter in the bench menu (#1462)', () => {
  it('is a row of its own, and by hand only with the parts washer bought: without one it runs in the menu as before', () => {
    const t = setup();
    t.unit.quad.filter = { clog: 0.8 };
    expect(t.bench.kindsFor(Object.assign(t.unit, { engine: { ...t.unit.engine }, quad: { ...t.unit.quad, snowBlade: null } }))).toContain('filter');
    t.game.shed = { has: (p) => p !== 'washer' };
    t.game.farm = { day: 1 };
    t.bench.begin('filter');
    expect(t.bench.hand.active).toBe(false);
    expect(t.bench.job).toBeInstanceOf(BenchJob);
    const w = setup();
    w.game.shed = { has: () => true };
    w.game.farm = { day: 1 };
    w.unit.quad.filter = { clog: 0.8 };
    w.bench.begin('filter');
    expect(w.bench.hand.active).toBe(true);
  });
});

describe('the drive belt check in the bench menu (#1466)', () => {
  it('is a row of its own on a vehicle whose service has it, done by hand', () => {
    const t = setup('bruin');
    expect(t.bench.kindsFor(t.unit)).toContain('belt');
    t.bench.begin('belt');
    expect(t.bench.hand.active).toBe(true);
    expect(t.bench.hand.hand.kind).toBe('belt');
  });

  it('says a wrong tool not held on in words that fit the fixing', async () => {
    const { slipText } = await import('../src/workshop/handJobHost.ts');
    expect(slipText('spanner13', 'wheel nuts')).toBe('The 13 mm spanner is the wrong size for the wheel nuts');
    expect(slipText('socketSet', 'fuel tap')).toBe("The socket set won't get on the fuel tap: it wants a spanner");
    expect(slipText('crossScrewdriver', 'magneto cover')).toBe("The cross-head screwdriver cams out of the magneto cover's screws");
  });
});

describe('the exhaust by hand at the bench (#1463)', () => {
  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key)?.isAvailable(), `${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }
  /** A vehicle's exhaust, as the models have it: the silencer can and the joint's marker at its front. */
  function exhaust() {
    const model = new THREE.Group();
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3), new THREE.MeshStandardMaterial());
    can.name = 'silencer';
    can.position.set(-0.27, 0.53, -0.74);
    const joint = new THREE.Object3D();
    joint.name = 'exhaustJoint';
    joint.position.set(0, 0.15, 0);
    can.add(joint);
    model.add(can);
    return model;
  }

  it("the Hornet's silencer: its bolts undone with the 10 mm spanner, the packing out and in, bolted back on, and it is quiet", () => {
    const t = setup('hornet', exhaust());
    t.unit.engine.silencerBlown = 0.8;
    t.bench.begin('packing');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.1);
    expect(t.bench.hand.status()).toMatch(/^Repack the silencer\nUndo the silencer and take it off: the silencer, inside the frame, under the tail on the right/);
    expect(t.bench.hand.glowing).toEqual([t.unit.quad.model.getObjectByName('silencer')]);
    step(t, 'silencer', 'spanner10', 1.1);
    step(t, 'silencer');
    step(t, 'silencer', null, 1.1);
    step(t, 'silencer', 'spanner10');
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.engine.silencerBlown).toBe(0);
  });

  it("the Tor's exhaust joint: the rag, the clamp slackened, pasted, pushed home and clamped, and the blow is gone", () => {
    const t = setup('tor', exhaust());
    const levels = { exhaustBlow: 0.6 };
    t.unit.quad.faults = { exhaustBlow: 0.6, levels, started: { exhaustBlow: true }, fix: (k) => delete levels[k], leave: (k, l) => (levels[k] = l), has: (k) => k in levels };
    t.bench.begin('exhaustJoint');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.1);
    step(t, 'exhaustJoint');
    expect(t.game.hud.toast).toHaveBeenCalledWith(expect.stringMatching(/^The rag: a puff at every beat/));
    step(t, 'exhaustJoint', 'spanner13', 0.9);
    step(t, 'exhaustJoint');
    step(t, 'exhaustJoint');
    step(t, 'exhaustJoint', 'spanner13', 0.8);
    expect(t.bench.hand.active).toBe(false);
    expect(levels.exhaustBlow).toBeUndefined();
  });
});

describe('inside the engine by hand at the bench (#1464)', () => {
  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key)?.isAvailable(), `${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }
  /** An engine's insides as the models mark them: the barrel, the head nuts and piston on it, the covers, adjusters and crank nut. */
  function engine() {
    const model = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), new THREE.MeshStandardMaterial());
    barrel.name = 'cylinder';
    barrel.position.set(0, 0.6, 0.1);
    model.add(barrel);
    const marks = { headNuts: [0.06, 0.15, 0.06], piston: [0, -0.07, 0.085], rockerCover: [0, 0.16, 0], tappetCovers: [0, 0.1, 0.1], valveAdjusters: [0.05, 0.15, -0.03], crankNut: [-0.16, -0.15, 0] };
    for (const [name, at] of Object.entries(marks)) {
      const m = new THREE.Object3D();
      m.name = name;
      m.position.set(...at);
      barrel.add(m);
    }
    return model;
  }

  it("the Hornet's top end: head nuts off with the socket set, the barrel off, the old piston held up and laid down, a new one in, and it is free", () => {
    const t = setup('hornet', engine());
    Object.assign(t.unit.engine, { params: { strokes: 2, wearMax: 1 }, scuff: 0.6, seized: false });
    t.shelf.n.piston = 1;
    t.bench.begin('topEnd');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.1);
    expect(t.bench.hand.status()).toMatch(/^Rebuild the top end\nCrack the head nuts a little at a time, across the corners, and lift the head off: the head nuts, on top of the cylinder head/);
    step(t, 'headNuts', 'socketSet', 1.1);
    step(t, 'barrel', null, 0.9);
    expect(t.bench.held?.reading.part).toBe('piston'); // the old one, held up to look at
    t.itemFor('piston').interact(); // laid on the bench
    expect(t.bench.held).toBeNull();
    step(t, 'piston');
    expect(t.shelf.n.piston).toBe(0);
    step(t, 'barrel', null, 1.2);
    step(t, 'headNuts', 'socketSet', 0.9);
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.engine.scuff).toBe(0);
  });

  it("the Tor's valves: the rocker cover, turned to the top, the gauge, the locknuts, the adjusters and the cover back, and the tick has gone", () => {
    const t = setup('tor', engine());
    const levels = { valves: 0.6 };
    t.unit.quad.faults = { valves: 0.6, levels, kept: {}, started: { valves: true }, fix: (k) => delete levels[k], leave: (k, l) => (levels[k] = l), has: (k) => k in levels };
    t.bench.begin('valves');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.1);
    step(t, 'rockerCover', 'spanner10');
    step(t, 'crankNut', 'socketSet', 0.9);
    step(t, 'valveAdjusters', 'feelerGauge');
    expect(t.game.hud.toast).toHaveBeenCalledWith(expect.stringMatching(/^The feeler gauge goes in/));
    step(t, 'valveAdjusters', 'spanner10', 0.9);
    step(t, 'valveAdjusters', 'flatScrewdriver', 0.9);
    step(t, 'valveAdjusters', 'spanner10', 0.7);
    step(t, 'rockerCover', 'spanner10');
    expect(t.bench.hand.active).toBe(false);
    expect(levels.valves).toBeUndefined();
  });
});

describe('the engine mounts by hand at the bench (#1465)', () => {
  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key)?.isAvailable(), `${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }
  /** An engine as the models mark it: the sump under it and the engine mounts on its side. */
  function engine() {
    const model = new THREE.Group();
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.5), new THREE.MeshStandardMaterial());
    block.name = 'cylinder';
    block.position.set(0, 0.6, 0.1);
    model.add(block);
    for (const [name, at] of Object.entries({ sump: [0, -0.14, 0], engineMounts: [0.16, -0.05, 0] })) {
      const m = new THREE.Object3D();
      m.name = name;
      m.position.set(...at);
      block.add(m);
    }
    return model;
  }

  for (const id of ['farm300', 'tor']) {
    it(`the ${id}'s mounts: the jack under the sump, the bolts on the socket set, new rubbers, let down and done up, and it runs smoothly`, () => {
      const t = setup(id, engine());
      const levels = { mounts: 0.6 };
      t.unit.quad.faults = { mounts: 0.6, levels, kept: {}, started: { mounts: true }, fix: (k) => delete levels[k], leave: (k, l) => (levels[k] = l), has: (k) => k in levels };
      t.bench.begin('mounts');
      expect(t.bench.hand.active).toBe(true);
      t.bench.update(0.1);
      expect(t.bench.hand.status()).toMatch(/^Renew the engine mounts\nPut the jack under the sump to take the engine weight: the sump/);
      step(t, 'sump');
      step(t, 'engineMounts', 'socketSet', 1.1);
      step(t, 'engineMounts');
      step(t, 'sump');
      step(t, 'engineMounts', 'socketSet', 0.8);
      expect(t.bench.hand.active).toBe(false);
      expect(levels.mounts).toBeUndefined();
    });
  }
});

// Brakes and wheels by hand (#1467), on the real models: the parts behind a wheel are on markers at its mounting, there with the wheel off.
describe('brakes and wheels by hand at the bench (#1467)', () => {
  let built;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    built = await buildAllModels();
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  }, 120000);

  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key)?.isAvailable(), `${t.unit.id}: ${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }
  function begin(id, kind, faults) {
    const { model, layout } = built.find((b) => b.id === id);
    const t = setup(id, model);
    t.shelf.n.bearing = 1;
    t.unit.quad.layout = layout;
    const levels = { caliper: 0.7, bearing: 0.7, brakeMud: 0.7 };
    t.unit.quad.faults = { tyreWheels: layout.wheels.map((_, i) => i), started: { caliper: true, bearing: true, brakeMud: true }, levels, fix: (k) => delete levels[k], leave: (k, l) => (levels[k] = l), ...faults };
    t.bench.begin(kind);
    expect(t.bench.hand.active, `${id} ${kind}`).toBe(true);
    t.bench.update(0.1);
    return { t, model, levels };
  }

  it("every vehicle's worn bearing: the wheel and hub off, the bearing behind it still there to drift and press, the hub back on, and it is gone", () => {
    for (const { id, layout } of built) {
      const i = layout.wheels.findIndex((w) => !w.outrigger && !(w.front ?? false));
      const { t, model, levels } = begin(id, 'bearing', { wheelOf: { bearing: i, caliper: -1 } });
      const wheel = model.getObjectByName(layout.wheels[i].name);
      const nut = t.bench.hand.hand.parts.hubNut ? 'hubNut' : 'axleNut';
      step(t, 'wheel');
      expect(t.game.hud.toast, id).toHaveBeenCalledWith(expect.stringMatching(/grumbles/));
      step(t, nut, 'socketSet', 1.1);
      expect(wheel.visible, `${id}: the wheel and hub off`).toBe(false);
      const marker = t.bench.hand.nodes.bearing;
      expect(marker.parent, `${id}: the bearing on the wheel's mounting, not the wheel`).toBe(wheel.parent);
      expect(marker.position.distanceTo(wheel.position), `${id}: at its axle`).toBeLessThan(0.2);
      step(t, 'bearing', 'hammer');
      expect(t.shelf.n.bearing, id).toBe(0);
      step(t, 'bearing', null, 1.2);
      step(t, 'bearing');
      step(t, nut, 'socketSet', 0.7);
      expect(t.bench.hand.active, id).toBe(false);
      expect(wheel.visible, `${id}: back on`).toBe(true);
      expect(levels.bearing, id).toBeUndefined();
      expect(wheel.parent.children.filter((o) => o.userData.handMarker), `${id}: its markers taken away`).toEqual([]);
    }
  });

  it("the old bike's seized brake: jacked, the rear wheel out, its drum soaked, tapped, worked free, greased, the wheel back and the lever squeezed", () => {
    const { t, model } = begin('plover', 'brake', {});
    t.unit.barnFind = { finished: new Set(), finish: vi.fn() };
    const wheel = model.getObjectByName('wheel_rl');
    expect(t.bench.hand.status()).toContain('the rear, from under the frame');
    step(t, 'wheel');
    step(t, 'axleNut', 'socketSet', 1);
    expect(wheel.visible).toBe(false);
    expect(t.bench.hand.status()).toContain('the brake drum, behind the rear wheel');
    step(t, 'brakeDrum');
    step(t, 'brakeDrum', 'hammer');
    step(t, 'brakeDrum', 'spanner13', 1);
    step(t, 'brakeDrum');
    step(t, 'axleNut', 'socketSet', 1);
    expect(wheel.visible).toBe(true);
    step(t, 'handlebars');
    expect(t.bench.hand.active).toBe(false);
  });

  it("the Bruin's dragging caliper from the pit, with the wheel on, and its brakes washed at the parts washer", () => {
    const { t, levels } = begin('bruin', 'caliper', { wheelOf: { caliper: 0, bearing: -1 } });
    expect(t.bench.hand.status()).toContain('front left');
    step(t, 'wheel');
    step(t, 'caliper', 'spanner13', 1);
    step(t, 'caliper', null, 1);
    step(t, 'caliper', 'spanner13', 0.8);
    expect(t.bench.hand.active).toBe(false);
    expect(levels.caliper).toBeUndefined();
    const washer = new THREE.Group();
    washer.name = 'parts-washer';
    t.game.scene.add(washer);
    const w = begin('bruin', 'brakeWash', { wheelOf: { caliper: -1, bearing: -1 } });
    w.t.game.scene.add(washer);
    w.t.bench.hand.findParts();
    step(w.t, 'wheel');
    step(w.t, 'wheelNuts', 'socketSet');
    step(w.t, 'caliper');
    expect(w.t.game.hud.toast).toHaveBeenCalledWith(expect.stringMatching(/^Looking it over: /));
    step(w.t, 'washer', null, 1.2);
    step(w.t, 'caliper');
    step(w.t, 'wheelNuts', 'socketSet', 0.7);
    expect(w.t.bench.hand.active).toBe(false);
    expect(w.levels.brakeMud).toBeUndefined();
  });
});

// The electrics by hand (#1468), on the real models: the seat or the bonnet is the vehicle's own, the battery leaves your hands for its tray
// as it is lowered in, and a pair of spotlamps shows as it goes on.
describe('the electrics by hand at the bench (#1468)', () => {
  let built;
  let Seat;
  let Bonnet;
  let poseBonnet;
  let spot;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    built = await buildAllModels();
    ({ Seat, Bonnet } = await import('../src/vehicle/bonnet.ts'));
    ({ poseBonnet } = await import('../src/vehicle/engineBay.ts'));
    spot = await import('../src/vehicle/spotlampModel.ts');
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  }, 120000);

  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key)?.isAvailable(), `${t.unit.id}: ${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }
  function begin(id, kind, quad = {}) {
    const { model } = built.find((b) => b.id === id);
    const t = setup(id, model);
    Object.assign(t.unit.quad, quad);
    t.game.power = { batteryOut: vi.fn(), batteryIn: vi.fn() };
    t.bench.begin(kind);
    expect(t.bench.hand.active, `${id} ${kind}`).toBe(true);
    t.bench.update(0.1);
    return { t, model };
  }

  it("the Farm 300's battery out: E on the seat takes it off, the black terminal then the red, and it comes out into your hands", () => {
    const seat = new Seat();
    const { t, model } = begin('farm300', 'chargeOn', { liftSeat: seat });
    expect(t.bench.hand.status()).toMatch(/^Take the battery out\nLift the seat off/);
    step(t, 'seat');
    expect(seat.off).toBe(true); // on its way off, as its own E sends it
    t.bench.update(0.1);
    expect(t.bench.hand.hand.step.id).toBe('seat'); // not off yet
    seat.set(true);
    liftSeat(model, 1); // the battery under it is built as it comes off
    t.bench.update(0.6); // and found again
    expect(t.bench.hand.hand.step.id).toBe('black');
    step(t, 'redTerminal', 'spanner10');
    expect(t.game.hud.toast).toHaveBeenCalledWith('Undo the black terminal first: always the black first');
    step(t, 'blackTerminal', 'spanner10', 0.6);
    step(t, 'redTerminal', 'spanner10', 0.6);
    step(t, 'battery');
    expect(t.bench.hand.active).toBe(false);
    expect(t.game.power.batteryOut).toHaveBeenCalledWith(t.unit);
  });

  it("the Tor's battery in: the bonnet up, lowered into its tray out of your hands, the hold-down, the red then the black, and the bonnet shut", () => {
    const bonnet = new Bonnet();
    const { t, model } = begin('tor', 'chargeOff', { bonnet });
    expect(t.bench.hand.status()).toMatch(/^Fit the battery you are carrying\nOpen the bonnet/);
    step(t, 'bonnet');
    expect(bonnet.open).toBe(true);
    bonnet.set(true);
    poseBonnet(model, 1); // the bay shows with it up
    t.bench.update(0.6);
    step(t, 'battery');
    expect(t.game.power.batteryIn).toHaveBeenCalledWith(t.unit); // in its tray, and your hands free for the spanner
    step(t, 'holdDown', 'spanner10', 0.6);
    step(t, 'redTerminal', 'spanner10', 0.6);
    step(t, 'blackTerminal', 'spanner10', 0.6);
    expect(t.bench.hand.status()).toMatch(/\nClose the bonnet/);
    step(t, 'bonnet');
    bonnet.set(false);
    t.bench.update(0.1);
    expect(t.bench.hand.active).toBe(false);
  });

  it("the Tor's spotlamps go on as you fit them: the stalks once bolted, the lamps once mounted, and off again if the job stops", () => {
    const { model } = built.find((b) => b.id === 'tor');
    spot.addSpotlamps(model);
    const fit = vi.fn();
    const { t } = begin('tor', 'spotlamps', { spotlamps: { fit } });
    const group = model.userData.spotGroup;
    const shown = () => (spot.setSpotlamps(model, false, 0), [group.visible, group.children.filter((c) => c.userData.spotStalk).every((c) => c.visible), group.children.filter((c) => c.isMesh && !c.userData.spotStalk).every((c) => c.visible)]);
    expect(shown()).toEqual([true, false, false]);
    step(t, 'spotStalks', 'spanner13', 1);
    expect(shown()).toEqual([true, true, false]);
    step(t, 'spotlamps');
    expect(shown()).toEqual([true, true, true]);
    poseBonnet(model, 1);
    step(t, 'redTerminal', 'spanner10', 0.8);
    step(t, 'spotlamps', null, 0.9);
    expect(t.bench.hand.active).toBe(false);
    expect(fit).toHaveBeenCalledWith(1); // aimed true
    expect(shown()[0]).toBe(false); // the job is over: the pair is the fitted state's (here the stub's, never fitted)
  });

  it("the Tor's bulbs, blades and horn: the headlamp rim off with the cross-head and back on with the bulbs", () => {
    const motWear = { renew: vi.fn(), horn: 0 };
    const { t, model } = begin('tor', 'electrics', { motWear });
    const rim = model.getObjectByName('headlampRim');
    step(t, 'headlamp', 'crossScrewdriver', 0.6);
    expect(rim.visible).toBe(false);
    step(t, 'headlamp');
    expect(rim.visible).toBe(true);
    step(t, 'wipers');
    step(t, 'horn', 'wireBrush', 0.8);
    step(t, 'horn', 'spanner10', 0.7);
    expect(t.bench.hand.active).toBe(false);
    expect(motWear.renew).toHaveBeenCalled();
  });
});

describe('the body and kit by hand at the bench (#1469)', () => {
  let built;
  let PlasticMarks;
  let blade;
  let buildTarp;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    built = await buildAllModels();
    ({ PlasticMarks } = await import('../src/vehicle/plasticMarks.ts'));
    blade = await import('../src/vehicle/snowBladeModel.ts');
    ({ buildTarp } = await import('../src/vehicle/rustyLook.ts'));
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  }, 120000);

  function step(t, key, tool = null, seconds = 0) {
    if (tool) t.kit.takeOut(tool);
    t.game.toolBoard.models[tool] ??= new THREE.Group();
    expect(t.itemFor(key)?.isAvailable(), `${t.unit.id}: ${key} to point at`).toBe(true);
    useOn(t, key, seconds);
    if (tool) t.kit.putInBox();
  }
  function begin(id, kind, quad = {}, dress = () => {}) {
    const { model, layout } = built.find((b) => b.id === id);
    dress(model, layout);
    const t = setup(id, model);
    t.unit.quad.layout = layout;
    Object.assign(t.unit.quad, quad);
    t.bench.begin(kind);
    expect(t.bench.hand.active, `${id} ${kind}`).toBe(true);
    t.bench.update(0.1);
    return { t, model, layout };
  }

  it("the Farm 300's bent track rod: jacked, looked over, the wheel off, the rod behind it trued at the vice, the wheel back and its nuts done up", () => {
    const left = {};
    const faults = { rodWheel: 1, rimWheel: -1, tyreWheels: [0, 1, 2, 3], steerWheels: [0, 1], started: { rod: true }, has: (k) => k === 'rod', fix: (k) => (left[k] = 0), leave: (k, l) => (left[k] = l) };
    // The wheels where quad.js hangs them (the built model has them all at its origin).
    const { t, model } = begin('farm300', 'crash', { faults }, (m, l) => l.wheels.forEach((w) => m.getObjectByName(w.name).position.set(w.x, 0.3, w.z)));
    const wheel = model.getObjectByName('wheel_fr');
    expect(t.bench.hand.status()).toContain('the front right, from under the frame');
    step(t, 'wheel');
    step(t, 'wheel');
    expect(t.game.hud.toast).toHaveBeenCalledWith(expect.stringMatching(/^Looking it over: the front right track rod is bent/));
    step(t, 'wheelNuts', 'socketSet', 1.1);
    expect(wheel.visible).toBe(false);
    const rod = t.bench.hand.nodes.trackRod;
    expect(rod.parent, "on the wheel's mounting, not the wheel").toBe(wheel.parent);
    const across = (o) => model.worldToLocal(o.getWorldPosition(new THREE.Vector3())).x;
    expect(Math.sign(across(rod)), 'on its own side').toBe(Math.sign(across(wheel)));
    expect(Math.abs(across(rod)), 'inboard of the wheel').toBeLessThan(Math.abs(across(wheel)) - 0.05);
    expect(Math.abs(across(rod)), 'but not in the middle').toBeGreaterThan(0.1);
    expect(t.bench.hand.status()).toContain('the track rod, behind the front right wheel, to the steering, with the vice');
    step(t, 'trackRod', null, 1.3);
    step(t, 'wheelNuts');
    expect(wheel.visible).toBe(true);
    step(t, 'wheelNuts', 'socketSet', 0.7);
    expect(t.bench.hand.active).toBe(false);
    expect(left).toEqual({ rod: 0 });
    expect(wheel.parent.children.filter((o) => o.userData.handMarker)).toEqual([]);
  });

  it("the Farm 300's cracked plastic: the job points at the crack, the holes drilled, the ties through and their tails snipped with the pliers", () => {
    const faults = { plasticPiece: 0, plasticPieces: [0, 1, 2, 3, 4], started: { plastic: true }, tiePlastic: vi.fn(() => 0) };
    const { t, model, layout } = begin('farm300', 'plasticTie', { faults });
    t.unit.quad.plasticMarks = new PlasticMarks(model, layout.wheels);
    t.bench.hand.findParts(); // as the game finds them again while the job is on
    const crack = t.bench.hand.nodes.plastic;
    expect(crack?.name).toBe('plasticCrack');
    expect(crack.position.distanceTo(t.unit.quad.plasticMarks.sites[0].point)).toBeLessThan(0.02);
    step(t, 'plastic');
    expect(t.game.hud.toast).toHaveBeenCalledWith(expect.stringMatching(/^Looking it over: the front left mudguard has cracked/));
    step(t, 'plastic', null, 0.9);
    step(t, 'plastic', null, 0.7);
    step(t, 'plastic', 'pliers');
    expect(t.bench.hand.active).toBe(false);
    expect(faults.tiePlastic).toHaveBeenCalled();
    expect(model.getObjectByName('plasticCrack'), 'its marker taken away').toBeUndefined();
  });

  it("the RB300's snow blade goes on as you fit it: the plate bolted, the frame once on its hinge, the strap once pinned, and off again in turn", () => {
    const state = { fitted: false, canFit: true, footHeight: 0.3, yaw: () => 0, fit: vi.fn(function (s) { this.fitted = true; this.sloppy = s; }), remove: vi.fn(function () { this.fitted = false; }) };
    const { t, model } = begin('rb300', 'snowBlade', { snowBlade: state }, (m) => m.userData.snowBlade || blade.addSnowBlade(m));
    const b = model.userData.snowBlade;
    const shown = () => (blade.setSnowBlade(model, state), [b.group.visible, b.plate.visible, b.frame.visible, b.strap.visible]);
    expect(shown()).toEqual([true, true, false, false]);
    step(t, 'bladeMount', 'socketSet', 1.1);
    step(t, 'bladeMount');
    t.bench.update(0.6);
    expect(shown()).toEqual([true, true, true, false]);
    step(t, 'anglePin', 'spanner13', 0.9);
    expect(shown()).toEqual([true, true, true, true]);
    step(t, 'liftStrap');
    expect(t.bench.hand.active).toBe(false);
    expect(state.fit).toHaveBeenCalledWith(false);
    expect(shown()).toEqual([true, true, true, true]);
    t.bench.unit = t.unit; // the menu open on it again
    t.bench.begin('snowBladeOff');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.6);
    const foot = () => b.head.getWorldPosition(new THREE.Vector3()).y;
    blade.poseSnowBlade(model, 0, 0);
    const down = foot();
    blade.poseSnowBlade(model, 0.3, 0);
    expect(foot() - down, 'lifted, the pin is higher').toBeGreaterThan(0.1);
    step(t, 'liftStrap');
    expect(shown()).toEqual([true, true, true, false]);
    expect(foot(), 'the strap off: let down on the floor, not hanging').toBeCloseTo(down, 3);
    step(t, 'bladeFrame', 'hammer', 1.1);
    expect(shown()).toEqual([true, true, false, false]);
    step(t, 'bladeMount', 'socketSet', 0.9);
    expect(t.bench.hand.active).toBe(false);
    expect(shown()).toEqual([false, true, true, true]); // off and hidden, whole for next time
  });

  it("the old bike's tarp comes off by hand, and its seized kickstart: the clutch cover off, oiled, tapped, worked, greased, the cover back and a kick", () => {
    const { t } = begin('plover', 'tarp', {}, (m) => m.getObjectByName('tarp') || (m.getObjectByName('bodyRoot') ?? m).add(buildTarp(m)));
    t.unit.barnFind = { finished: new Set(), finish: vi.fn() };
    expect(t.bench.hand.status()).toMatch(/^Take the tarp off\nUntie the old ropes: the tarp, over it all/);
    step(t, 'tarp');
    step(t, 'tarp', null, 1.3);
    step(t, 'tarp');
    expect(t.bench.hand.active).toBe(false);
    t.bench.unit = t.unit; // the menu open on it again
    t.bench.begin('kick');
    expect(t.bench.hand.active).toBe(true);
    t.bench.update(0.1);
    step(t, 'kickStart');
    expect(t.game.hud.toast).toHaveBeenLastCalledWith('Take the clutch cover off first');
    step(t, 'clutchCover', 'spanner10');
    step(t, 'kickStart');
    step(t, 'kickStart', 'hammer');
    step(t, 'kickStart', null, 1);
    step(t, 'kickStart');
    step(t, 'clutchCover', 'spanner10', 0.7);
    step(t, 'kickStart');
    expect(t.bench.hand.active).toBe(false);
  });
});

describe('the jobs that can be done with the engine running (#2122)', () => {
  let farm300;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    [farm300] = await buildAllModels(['farm300']);
    // buildAllModels stubs a document with no body: the bench's close wants one
    vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  });

  /** The Farm 300 with its real params and a real engine, switched off, by the open toolbox in a stand-in game round the real bench and toolbox. */
  const yard = async (options = {}) => {
    const { yardGame } = await import('./helpers/yardGame.js');
    const t = yardGame(farm300, options);
    const e = new EngineModel(t.unit.engine.params, { random: stream(7, 'test') });
    Object.assign(e, { dayTemp: 12, dayDamp: 0.5, bore: 0 });
    t.unit.engine = e;
    t.e = e;
    return t;
  };
  /** Starts it as the starter catching would leave it: warm, the key on, running at its tickover. */
  const start = (e) => {
    e.setIgnition(true);
    e.setTemperature(1);
    e.state = 'running';
    e.rpm = e.params.idleRpmWarm;
  };
  /** A frame of `dt`: the engine runs, and E is held on the job's part when `holding`, as the game hands it on. */
  const frame = (t, dt, holding = false) => {
    const host = t.game.bench.hand;
    if (holding && host.hand?.holding) host.holdOn(dt);
    t.game.input.isDown = (code) => holding && code === 'KeyE'; // E alone: Shift held with it turns a setting the other way (#2186)
    t.game.bench.update(dt);
    if (t.e.isRunning) t.e.update(dt, {});
  };
  const run = (t, seconds, holding = false) => {
    for (let s = 0; s < seconds; s += 1 / 60) frame(t, 1 / 60, holding);
  };
  const startJob = (t, id) => t.ws.yardRun(t.unit, YARD_JOB_BY_ID[id]);
  /** The step's tool taken out of the box, and E pressed with it on the job's own part: the turn step's hold begins. */
  const press = (t) => {
    const act = t.game.bench.hand.hand.act;
    if (act.with !== 'hand' && t.kit.held() !== act.with) t.kit.takeOut(act.with);
    fetchFor(t, act.on);
    t.game.bench.hand.use(act.on);
  };

  it('marks exactly the idle, the mixture, the throttle stop and the tyres, each way, in the jobs\' own tables', () => {
    expect(Object.keys(JOBS).filter(withEngineRunning).sort()).toEqual(['idleDown', 'idleUp', 'leaner', 'richer', 'stopIn', 'stopOut', 'tyresDown', 'tyresUp']);
    expect(Object.keys(TUNE_JOBS).filter((k) => TUNE_JOBS[k].running).sort()).toEqual(['idleDown', 'idleUp', 'leaner', 'richer', 'stopIn', 'stopOut', 'tyresDown', 'tyresUp']);
    for (const kind of Object.keys(JOBS)) expect(JOBS[kind].running === true || JOBS[kind].running === undefined, kind).toBe(true);
  });

  it('an idle job carries on through the engine being started, and the tickover follows the screw a click at a time', async () => {
    const t = await yard();
    startJob(t, 'row:idle:down');
    const host = t.game.bench.hand;
    expect(host.active).toBe(true);
    expect(host.hand.job.kind).toBe('idleDown');
    start(t.e);
    run(t, 3);
    expect(t.e.isRunning).toBe(true);
    expect(host.active).toBe(true);
    expect(t.game.hud.toast).not.toHaveBeenCalledWith('Bench work stopped');
    // Held on the screw, each click backs it out: the engine's own warm idle, its tickover target and its revs (what the dash's
    // tacho reads, quad.ts) come down with it, a click at a time, while the job goes on.
    press(t);
    const idles = [t.e.params.idleRpmWarm];
    const revs = [];
    let sum = 0;
    let n = 0;
    for (let s = 0; s < 2.2; s += 1 / 60) {
      frame(t, 1 / 60, true);
      sum += t.e.rpm;
      n++;
      if (t.e.params.idleRpmWarm !== idles[idles.length - 1]) {
        idles.push(t.e.params.idleRpmWarm);
        revs.push(sum / n);
        sum = 0;
        n = 0;
      }
    }
    expect(idles.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < idles.length; i++) expect(idles[i]).toBeLessThan(idles[i - 1]);
    for (let i = 2; i < revs.length; i++) expect(revs[i], `click ${i}`).toBeLessThan(revs[i - 1]);
    expect(t.e.idleTarget).toBeLessThan(idles[0] - 100);
    expect(host.active).toBe(true);
    // Let go: the job waits to be told it is done (#2186), and a tap of E says it is, where it got to; it ticks over there.
    run(t, 0.1);
    expect(host.active).toBe(true);
    press(t);
    run(t, 0.1);
    expect(host.active).toBe(false);
    run(t, 3);
    expect(Math.abs(t.e.rpm - t.e.params.idleRpmWarm)).toBeLessThan(150);
  });

  it('the mixture\'s click reaches the running engine at once', async () => {
    const t = await yard();
    start(t.e);
    run(t, 2);
    startJob(t, 'row:mixture:down');
    expect(t.game.bench.hand.hand.job.kind).toBe('leaner');
    press(t);
    const trim = t.e.params.mixtureTrim;
    let mixture = t.e.mixture;
    for (let s = 0; s < 0.6 && t.e.params.mixtureTrim === trim; s += 1 / 60) {
      mixture = t.e.mixture;
      frame(t, 1 / 60, true);
    }
    expect(t.e.params.mixtureTrim).toBeLessThan(trim); // the click, on the engine's own params
    expect(t.e.mixture).toBeLessThan(mixture - 0.01); // and leaner the step it was made
    expect(t.game.bench.hand.active).toBe(true);
  });

  it('a plug change stops when the engine starts, as every job without the mark does', async () => {
    const t = await yard();
    startJob(t, 'plugChange');
    expect(t.game.bench.hand.hand.job.kind).toBe('plug');
    start(t.e);
    frame(t, 1 / 60);
    expect(t.game.bench.hand.active).toBe(false);
    expect(t.game.hud.toast).toHaveBeenLastCalledWith('Bench work stopped');
  });

  it('a marked job on a running engine still stops when it moves off or you get on', async () => {
    const t = await yard();
    start(t.e);
    startJob(t, 'row:idle:up');
    frame(t, 1 / 60);
    expect(t.game.bench.hand.active).toBe(true);
    t.unit.quad.speed = 2;
    frame(t, 1 / 60);
    expect(t.game.bench.hand.active).toBe(false);
    t.unit.quad.speed = 0;
    startJob(t, 'row:limiter:up');
    frame(t, 1 / 60);
    expect(t.game.bench.hand.active).toBe(true);
    t.game.player.isRiding = true;
    frame(t, 1 / 60);
    expect(t.game.bench.hand.active).toBe(false);
  });

  it('a marked job carries on if the engine stalls under it', async () => {
    const t = await yard();
    start(t.e);
    startJob(t, 'row:idle:up');
    t.e.state = 'stalled';
    frame(t, 1 / 60);
    expect(t.game.bench.hand.active).toBe(true);
  });

  it('the bench\'s menu opens on a running vehicle, the four jobs\' rows live and the rest greyed, saying to switch it off first', async () => {
    const t = await yard({ compressor: true });
    const { unit } = t;
    const bench = t.game.bench;
    start(t.e);
    bench.toolboxHere = () => true;
    bench.unitAtBench = () => unit;
    expect(bench.prompt()).toBe(`Work on the ${unit.label} at the bench`);
    bench.show = vi.fn();
    bench.reveal = vi.fn();
    bench.open();
    expect(bench.show).toHaveBeenCalledWith(unit);
    bench.unit = unit;
    for (const kind of ['idleUp', 'idleDown', 'leaner', 'richer', 'stopOut', 'stopIn', 'tyresUp', 'tyresDown']) {
      expect(bench.canBegin(kind, unit), kind).toBe(true);
      expect(bench.noteFor(kind, unit, true), kind).toBe('');
    }
    const off = ` (switch the ${unit.label} off first)`;
    for (const kind of ['plug', 'revsUp', 'clutchStiffer', 'stock', 'carb', 'filter', 'swap']) {
      expect(bench.canBegin(kind, unit), kind).toBe(false);
      expect(bench.noteFor(kind, unit, false), kind).toBe(off);
    }
    // The full service greys too, and won't start.
    bench.servicePlanFor = () => ['plug'];
    expect(bench.serviceRow(unit, 1)).toMatch(new RegExp(`^<div class="bn-row bn-service off".*Full service \\(switch the ${unit.label} off first\\)`));
    bench.startService();
    expect(bench.services.size).toBe(0);
    expect(t.game.hud.toast).toHaveBeenLastCalledWith(`Switch the ${unit.label} off first`);
    // Switched off, everything is as it was.
    t.e.state = 'off';
    expect(bench.canBegin('plug', unit)).toBe(true);
    expect(bench.noteFor('plug', unit, true)).toBe('');
  });

  it('the menu stays open as the engine starts under it, and a job on the card without the mark stops', async () => {
    const t = await yard();
    const { unit } = t;
    const bench = t.game.bench;
    bench.unit = unit;
    start(t.e);
    bench.update(1 / 60);
    expect(bench.close).not.toHaveBeenCalled();
    bench.job = new BenchJob('plug', bench.params, t.game.spares);
    bench.update(1 / 60);
    expect(bench.close).toHaveBeenCalled();
  });

  it('the console and the Girls tab start a marked job on a running vehicle, and refuse the rest as the toolbox and the bench do', async () => {
    const t = await yard();
    const { unit } = t;
    const host = t.game.bench.hand;
    start(t.e);
    expect(host.debugYard(null, 'plug')).toBe('no vehicle switched off with a spark plug to change');
    expect(host.active).toBe(false);
    t.game.bench.unitAtBench = () => unit;
    expect(host.debugStart('plug')).toBe(`switch the ${unit.label} off first`);
    expect(host.active).toBe(false);
    expect(host.debugYard(null, 'idleDown')).toMatch(/^started /);
    expect(host.hand.job.kind).toBe('idleDown');
    frame(t, 1 / 60);
    expect(host.active).toBe(true);
  });
});

describe('the Farm 300\'s plug change played by a player\'s stand-in from the tool board and the toolbox to done (#2125)', () => {
  // The stand-in (tests/helpers/playByHand.js) goes only by the guide's words and the prompts, through the game's own Interaction; every
  // other job on every vehicle is played the same way in tests/benchHandPlayQuads.test.js and tests/benchHandPlayOthers.test.js.
  vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn() });

  it('at the bench, starting with the socket set in your hands: hung back on the board, the plug spanner off the board (#2188), a new plug in', async () => {
    const [built] = await vehiclesFor(['farm300']);
    const s = playStandIn(built);
    expect(takeTool(s, 'socket set')).toBe(null);
    expect(s.board.kit.held()).toBe('socketSet');
    expect(playAtBench(s, 'plug')).toEqual({ done: true });
    expect(s.log).toContain('hung the socket set on the tool board');
    expect(s.log).toContain('took the plug spanner off the tool board'); // with the toolbox on the bench its tools hang on the board (#2188)
    expect(s.toasts).toContain('New plug in, and it fires first time');
  });

  it('from the toolbox stood open by it in the yard: the plug spanner out of its tray, a new plug in', async () => {
    const [built] = await vehiclesFor(['farm300']);
    const s = playStandIn(built, { yard: true });
    expect(playInYard(s, YARD_JOB_BY_ID.plugChange)).toEqual({ done: true });
    expect(s.log).toContain('took the plug spanner out of the toolbox');
    expect(s.toasts).toContain('New plug in, and it fires first time');
  });

  it('from the toolbox with the socket set put in it for another job: the plug spanner still comes out of the well beside it', async () => {
    const [built] = await vehiclesFor(['farm300']);
    const s = playStandIn(built, { yard: true });
    expect(takeTool(s, 'socket set')).toBe(null);
    expect(putAway(s)).toBe(true); // in the box, as the toolbox says to for a puncture
    expect(s.log).toEqual(['took the socket set off the tool board', 'put the socket set in the toolbox']);
    expect(playInYard(s, YARD_JOB_BY_ID.plugChange)).toEqual({ done: true });
    expect(s.log).toContain('took the plug spanner out of the toolbox');
    expect(s.toasts).toContain('New plug in, and it fires first time');
  });
});
