import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { Bench } from '../src/workshop/bench.js';
import { HandJobHost } from '../src/workshop/handJobHost.js';
import { BenchJob, DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.js';
import { ToolKit } from '../src/items/toolKit.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// A job done by hand, begun from the bench menu (#220), with a stand-in game (game.js is never built in tests) and the Farm 300's real
// model, so the parts the job spec names are the ones on the quad.
let farm300Model;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  const { buildQuadModel } = await import('../src/vehicle/quadModel.js');
  const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.js');
  const spec = QUAD_SPECS.find((s) => s.id === 'farm300');
  farm300Model = () => buildQuadModel({ bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style, chokeStyle: spec.chokeStyle });
});

function setup(id = 'farm300') {
  const model = id === 'farm300' ? farm300Model() : new THREE.Group();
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
  const shelf = { n: { plug: 2 }, count(p) { return this.n[p] ?? 0; }, take(p) { this.n[p]--; } };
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

/** E pressed on a part, then held for `seconds`, then let go. */
function useOn(t, key, seconds = 0) {
  const item = t.itemFor(key);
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
    expect(t.game.toolBoard.models.plugSpanner.parent).toBe(t.bench.hand.spin); // its working end on the plug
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
    t.bench.begin('plug');
    expect(t.bench.job).toBeInstanceOf(BenchJob);
    expect(t.bench.hand.active).toBe(false);
    const f = setup();
    f.bench.begin('plug', true);
    expect(f.bench.job).toBeInstanceOf(BenchJob);
    expect(f.bench.hand.active).toBe(false);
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
    expect(t.game.toolBoard.models.plugSpanner.parent).toBe(t.bench.hand.spin);
    for (let i = 0; i < 5 && t.bench.hand.active; i++) t.bench.hand.debugStep();
    expect(t.bench.hand.active).toBe(false);
    expect(t.unit.engine.fouling).toBe(0);
  });
});

describe('asking a girl for the tool', () => {
  const girl = (id) => ({ character: { id }, voice: { say: vi.fn() } });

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
    const jess = girl('jess');
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0);
    t.bench.hand.wheelOptions(jess)[0].run();
    spy.mockRestore();
    expect(t.kit.held()).not.toBe('plugSpanner');
    expect(jess.voice.say).toHaveBeenCalledWith('prankGiggle', { force: true });
  });
});
