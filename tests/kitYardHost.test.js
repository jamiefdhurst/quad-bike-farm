import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { Bench } from '../src/workshop/bench.js';
import { HandJobHost } from '../src/workshop/handJobHost.js';
import { BenchJob, DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.js';
import { jobSpec } from '../src/workshop/handJob.js';
import { silencerParts } from '../src/workshop/kitYardSteps.js';
import { PodRack } from '../src/vehicle/pods.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The kit by hand on the vehicle (#1615), with a stand-in game and the Farm 300's real model, as benchHand.test.js does: the silencer
// leaves the model once lifted off and is back once offered up, and a pod shows on its mount once sat there, coming off again if the job
// stops before it is clamped.
let farm300Model;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  const { buildQuadModel } = await import('../src/vehicle/quadModel.js');
  const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.js');
  const spec = QUAD_SPECS.find((s) => s.id === 'farm300');
  farm300Model = () => buildQuadModel({ bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style, chokeStyle: spec.chokeStyle });
});

function setup() {
  const model = farm300Model();
  model.updateMatrixWorld(true);
  const mount = model.userData.podMount;
  // The quad's own pod handling (Quad.fitPod, removePod), on the model's mount.
  const quad = {
    model,
    speed: 0,
    faults: {},
    position: new THREE.Vector3(),
    pod: null,
    fitPod(pod) {
      if (this.pod) return false;
      mount.add(pod.group);
      this.pod = pod;
      return true;
    },
    removePod() {
      this.pod?.group.removeFromParent();
      this.pod = null;
    },
  };
  const unit = { id: 'u1', label: 'Farm 300', model: 'farm300', spec: { id: 'farm300' }, engine: { isRunning: false, state: 'off', silencerOff: false, silencerBlown: 0, params: { strokes: 4 } }, quad };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  scene.add(camera);
  const farDetail = { wake: vi.fn() };
  const game = {
    scene,
    camera,
    interaction: { add: (item) => item },
    hud: { toast: vi.fn() },
    audioHub: { useCue: vi.fn() },
    player: { isRiding: false },
    input: { isDown: () => true, wasPressed: () => false },
    spares: { count: () => 9, take: () => {} },
    companions: [],
    notice: vi.fn(),
    notebook: { note: vi.fn() },
    girlBenchFinished: vi.fn(),
    farmJobs: { serviceJobNoted: vi.fn() },
    toolBoard: { models: {}, sync: vi.fn() },
    world: { layout: { bench: { x: 0, z: 0, yaw: 0, length: 2, height: 0.9 } }, heightAt: () => 0, farDetail },
    podRack: new PodRack(['u1']),
    pods: { analogue: { group: new THREE.Group() }, digital: { group: new THREE.Group() } },
  };
  const bench = Object.assign(Object.create(Bench.prototype), {
    game, params: { ...DEFAULT_BENCH_PARAMS }, unit, job: null, row: 0, held: null, partModel: null, laid: null, hidden: [], services: new Map(),
    render: () => {}, canBegin: () => true, stillFound: () => false, close: vi.fn(function () { this.unit = null; this.job = null; }),
  });
  bench.hand = new HandJobHost(game, bench);
  const start = (kind) => bench.hand.start(unit, new BenchJob(kind, bench.params, game.spares), jobSpec('farm300', kind), { yard: true });
  const shown = () => silencerParts(model).map((o) => o.visible);
  return { bench, game, unit, model, start, shown, farDetail, hand: bench.hand };
}

describe('the silencer by hand on the model (#1615)', () => {
  it('stays on while its bolts come undone, goes once lifted off, and stays off', () => {
    const t = setup();
    t.start('silencerOff');
    t.hand.debugStep(); // the bolts undone
    expect(t.shown().every(Boolean)).toBe(true);
    t.hand.debugStep(); // lifted off: the job is done
    expect(t.unit.engine.silencerOff).toBe(true);
    expect(t.shown().some(Boolean)).toBe(false);
    expect(t.farDetail.wake).toHaveBeenCalledWith(t.model); // its merged copy put back first
  });

  it('putting it back, it shows once offered up, and goes again if the job stops before its bolts are done', () => {
    const t = setup();
    t.start('silencerOff');
    t.hand.debugStep();
    t.hand.debugStep();
    t.start('silencerOn');
    expect(t.shown().some(Boolean)).toBe(false);
    t.hand.debugStep(); // offered up
    expect(t.shown().every(Boolean)).toBe(true);
    t.hand.stop(); // walked away with its bolts not done
    expect(t.unit.engine.silencerOff).toBe(true);
    expect(t.shown().some(Boolean)).toBe(false);
    t.start('silencerOn');
    t.hand.debugStep();
    t.hand.debugStep(); // bolts done up
    expect(t.unit.engine.silencerOff).toBe(false);
    expect(t.shown().every(Boolean)).toBe(true);
  });
});

describe('a pod by hand on the model (#1615)', () => {
  it('shows on its mount once sat there, and comes off again if the job stops before it is clamped', () => {
    const t = setup();
    const pod = t.game.pods.analogue.group;
    t.start('podAnalogue');
    expect(pod.parent).toBeNull();
    t.hand.debugStep(); // sat on its mount
    expect(pod.parent).toBe(t.model.userData.podMount);
    t.hand.stop();
    expect(pod.parent).toBeNull();
    expect(t.unit.quad.pod).toBeNull();
    expect(t.game.podRack.inToolbox('analogue')).toBe(true);
  });

  it('once clamped the rack has it on the vehicle and it stays; taken off, it is back in the toolbox', () => {
    const t = setup();
    const pod = t.game.pods.digital.group;
    t.start('podDigital');
    t.hand.debugStep();
    t.hand.debugStep(); // clamped: done
    expect(t.game.podRack.podOn('u1')).toBe('digital');
    expect(pod.parent).toBe(t.model.userData.podMount);
    t.start('podOff');
    t.hand.debugStep(); // clamp undone
    expect(pod.parent).toBe(t.model.userData.podMount);
    t.hand.debugStep(); // lifted off
    expect(t.game.podRack.inToolbox('digital')).toBe(true);
    expect(pod.parent).toBeNull();
  });
});

describe('the bench lists the kit for the way each can go (#1615)', () => {
  it('the silencer off or on, and either pod or taking one off, each only while it can start', () => {
    const t = setup();
    const kinds = () => Bench.prototype.kitKindsFor.call(t.bench, t.unit);
    const can = (k) => Bench.prototype.canBegin.call(t.bench, k, t.unit);
    expect(kinds()).toEqual(['silencerOff', 'podAnalogue', 'podDigital']);
    t.unit.engine.silencerOff = true;
    t.game.podRack.fit('analogue', 'u1');
    expect(kinds()).toEqual(['silencerOn', 'podOff']);
    expect(can('silencerOn')).toBe(true);
    expect(can('silencerOff')).toBe(false);
    expect(can('podDigital')).toBe(false); // a pod is on it already
    expect(can('podOff')).toBe(true);
  });

  it("won't repack, patch or seal the exhaust while the silencer is off, and says why", () => {
    const t = setup();
    t.bench.shedWhyNot = () => null;
    t.bench.partOk = () => true;
    t.bench.batteryHandsOk = () => true;
    t.unit.engine.silencerOff = true;
    for (const k of ['packing', 'exhaust', 'exhaustJoint']) {
      expect(Bench.prototype.canBegin.call(t.bench, k, t.unit), k).toBe(false);
      expect(Bench.prototype.noteFor.call(t.bench, k, t.unit, false), k).toBe(' (put the silencer back on first)');
    }
  });
});
