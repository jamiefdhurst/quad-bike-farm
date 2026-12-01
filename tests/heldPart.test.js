import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { HeldPart, PART_OF_JOB, PART_READINGS, PUT_CHOICES, CHAIN_HANG, PLUG_GAP, FILTER_CAKED, FILTER_DUSTY, guessPart, partLine, partReading, putText, turnToLight } from '../src/workshop/heldPart.js';
import { BenchJob, DEFAULT_BENCH_PARAMS as P, JOBS, readPlug } from '../src/workshop/benchJobs.js';
import { readScoring } from '../src/engine/topEnd.js';
import { buildHeldPart, turnPart } from '../src/workshop/partModels.js';
import { HELD } from '../src/items/heldView.js';
import { CompanionVoice } from '../src/npc/companionVoice.js';
import { AMY_BENCH_LINES, JESS_BENCH_LINES } from '../src/npc/benchLines.js';
import { NOTICE_KINDS } from '../src/npc/attention.js';
import { REACTIONS, reactionTo } from '../src/npc/reactions.js';
import { Bench } from '../src/workshop/bench.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// #223: what you take off at the bench is held up in front of you showing its state, put down on the bench or back in, and the girls lean in
// and say what they make of it.

const engine = (o = {}) => ({ params: { strokes: 2 }, wear: 0, oilRich: 0, fouling: 0, rich: 0, mixture: 0, scuff: 0, seized: false, ...o });
const faults = (chain = 0, dry = 0) => ({ started: { chain: chain > 0 }, levels: { chain }, chainDryness: dry });

describe('which part each look step hands you, and its state', () => {
  it('the plug reads as readPlug says, with a wider gap when worn', () => {
    const cases = [engine(), engine({ fouling: 1 }), engine({ mixture: -1 }), engine({ wear: 0.9 }), engine({ params: { strokes: 4 }, wear: 0.9 })];
    const kinds = cases.map((e) => {
      const r = partReading('plug', { engine: e });
      expect(r.part).toBe('plug');
      expect(r.kind).toBe(readPlug(e, P).kind);
      expect(r.gap).toBe(PLUG_GAP[r.kind]);
      return r.kind;
    });
    expect(kinds).toEqual(['healthy', 'rich', 'lean', 'oily', 'worn']);
    expect(PLUG_GAP.worn).toBeGreaterThan(PLUG_GAP.healthy);
  });

  it('the air filter reads clean, dusty or caked from how clogged it is', () => {
    const at = (clog) => partReading('filter', { engine: engine(), filter: { clog } });
    expect(at(0).kind).toBe('clean');
    expect(at(FILTER_DUSTY).kind).toBe('dusty');
    expect(at(FILTER_CAKED).kind).toBe('caked');
    expect(at(0.8).clog).toBe(0.8);
    expect(partReading('filter', { engine: engine() }).kind).toBe('clean'); // a vehicle with no filter of its own
  });

  it('the piston reads as readScoring says', () => {
    for (const e of [engine({ scuff: 0.1 }), engine({ scuff: 0.8 }), engine({ seized: true })]) {
      const r = partReading('topEnd', { engine: e });
      expect(r.part).toBe('piston');
      expect(r.kind).toBe(readScoring(e, P).kind);
    }
  });

  it('the chain reads by its slack, and says when it is bone dry', () => {
    const kinds = [0, 0.3, 0.6, 0.9].map((l) => partReading('chain', { engine: engine(), faults: faults(l) }));
    expect(kinds.map((r) => r.kind)).toEqual(['snug', 'loose', 'slack', 'drooping']);
    expect(kinds.map((r) => r.hang)).toEqual([CHAIN_HANG.snug, CHAIN_HANG.loose, CHAIN_HANG.slack, CHAIN_HANG.drooping]);
    expect(partReading('chain', { engine: engine(), faults: faults(0.3, 0.9) }).dry).toBe(true);
  });

  it('only the plug, filter, top end and chain jobs hand you a part, each from a look step', () => {
    expect(partReading('valves', { engine: engine(), faults: faults() })).toBeNull();
    for (const job of Object.keys(PART_OF_JOB)) expect(JOBS[job].steps.some((s) => s.inspect), job).toBe(true);
  });
});

describe('putting it down on the bench or back in', () => {
  it('the bench carries the job on, back in stops it, and it can only be put once', () => {
    const r = { part: 'plug', kind: 'rich' };
    const a = new HeldPart(r);
    expect(a.put('bench')).toEqual({ carryOn: true });
    expect(a.put('back')).toBeNull();
    expect(new HeldPart(r).put('back')).toEqual({ carryOn: false });
    expect(new HeldPart(r).put('floor')).toBeNull();
    for (const c of PUT_CHOICES) expect(putText(c, 'filter')).toMatch(/air filter/);
  });

  it('turns to the light a little either way while you hold it', () => {
    const a = new HeldPart({ part: 'piston', kind: 'deep' });
    const seen = [];
    for (let i = 0; i < 60; i++) {
      a.update(0.1);
      seen.push(a.turn);
    }
    expect(Math.max(...seen)).toBeGreaterThan(0.5);
    expect(Math.min(...seen)).toBeLessThan(-0.5);
    expect(Math.max(...seen.map(Math.abs))).toBeLessThanOrEqual(turnToLight(1.25) + 1e-9);
  });
});

describe('each part is drawn as its reading says', () => {
  const meshes = (g) => {
    const out = [];
    g.traverse((o) => o.isMesh && out.push(o));
    return out;
  };
  const colours = (g) => new Set(meshes(g).map((m) => m.material.color.getHexString()));

  it('has a model and a place in view for every reading of every part', () => {
    for (const [part, kinds] of Object.entries(PART_READINGS)) {
      expect(HELD[`${part}Part`], part).toBeTruthy();
      // Counting each instance of the chain's links and rollers as a piece.
      for (const kind of kinds) expect(meshes(buildHeldPart({ part, kind, gap: 0.7, clog: 0.3 })).reduce((n, m) => n + (m.count ?? 1), 0), `${part} ${kind}`).toBeGreaterThan(3);
    }
  });

  it('the plug\'s nose is coloured by the reading', () => {
    const noses = PART_READINGS.plug.map((kind) => [...colours(buildHeldPart({ part: 'plug', kind, gap: PLUG_GAP[kind] }))].sort().join());
    expect(new Set(noses).size).toBe(PART_READINGS.plug.length);
  });

  it('the filter darkens with muck, and a caked one has mud in its folds', () => {
    const clean = buildHeldPart({ part: 'filter', kind: 'clean', clog: 0 });
    const caked = buildHeldPart({ part: 'filter', kind: 'caked', clog: 0.9 });
    const light = (g) => Math.max(...meshes(g).map((m) => m.material.color.getHSL({}).l));
    expect(light(caked)).toBeLessThan(light(clean));
    expect(meshes(caked).length).toBeGreaterThan(meshes(clean).length);
  });

  it('the piston shows more marks the worse it is', () => {
    const n = (kind) => meshes(buildHeldPart({ part: 'piston', kind })).length;
    expect(n('deep')).toBeGreaterThan(n('light'));
    expect(n('seized')).toBeGreaterThan(n('light'));
  });

  it('the chain hangs lower the more it has stretched, and a dry one is rust coloured', () => {
    const depth = (kind) => new THREE.Box3().setFromObject(buildHeldPart({ part: 'chain', kind })).min.y;
    expect(depth('drooping')).toBeLessThan(depth('slack'));
    expect(depth('slack')).toBeLessThan(depth('snug'));
    const hue = (dry) => meshes(buildHeldPart({ part: 'chain', kind: 'loose', dry }))[0].material.color.getHSL({});
    expect(hue(true).s).toBeGreaterThan(hue(false).s);
  });

  it('has no two faces fighting in one plane', () => {
    for (const [part, kinds] of Object.entries(PART_READINGS)) {
      for (const kind of kinds) {
        const fights = coplanarOverlaps(buildHeldPart({ part, kind, gap: PLUG_GAP[kind], clog: 0.3 }), { gap: 0.0001, minArea: 2e-7 });
        expect(fights, `${part} ${kind}`).toEqual([]);
      }
    }
  });

  it('a part turns to the light about its own axis', () => {
    const g = buildHeldPart({ part: 'plug', kind: 'lean', gap: 0.75 });
    turnPart(g, 0.6);
    expect(g.userData.spin.rotation.y).toBe(0.6);
    turnPart(buildHeldPart({ part: 'chain', kind: 'snug' }), 0.6); // the chain doesn't turn, and doesn't mind being asked
  });
});

describe('a girl near you leans in and says what she makes of it', () => {
  const voice = (distance, accuracy) => {
    const said = [];
    const v = Object.assign(Object.create(CompanionVoice.prototype), {
      head: new THREE.Vector3(distance, 1.6, 0),
      listener: new THREE.Vector3(0, 1.6, 0),
      params: { voiceRange: 30 },
      companion: { params: { diagnoseAccuracy: accuracy } },
      say: (key) => (said.push(key), key),
    });
    return { v, said };
  };

  it('says the line for what it means, if she is near enough', () => {
    const { v, said } = voice(2, 0.9);
    expect(v.onPart('filter', 'caked', () => 0)).toBe('filterCaked');
    v.onPart('chain', 'drooping', () => 0);
    v.onPart('piston', 'seized', () => 0);
    v.onPart('plug', 'rich', () => 0);
    expect(said).toEqual(['filterCaked', 'chainDrooping', 'pistonSeized', 'plugRich']);
    expect(voice(8, 0.9).v.onPart('filter', 'caked', () => 0)).toBeNull(); // too far to see it, and to lean in
    expect(voice(20, 0.9).v.onPart('filter', 'caked', () => 0)).toBeNull();
  });

  it('can get it wrong (Jess often does), but always about the same part', () => {
    const { v } = voice(2, 0.5);
    expect(v.onPart('chain', 'snug', () => 0.99)).toMatch(/^chain(Loose|Slack|Drooping)$/);
    expect(guessPart('piston', 'light', 0.5, () => 0.99)).not.toBe('light');
  });

  it('both girls have a line for every reading of every part', () => {
    for (const [part, kinds] of Object.entries(PART_READINGS)) {
      for (const kind of kinds) {
        expect(AMY_BENCH_LINES[partLine(part, kind)], `Amy ${part} ${kind}`).toBeTruthy();
        expect(JESS_BENCH_LINES[partLine(part, kind)], `Jess ${part} ${kind}`).toBeTruthy();
      }
    }
  });

  it('a part held up is a notice she leans in to see, close to', () => {
    expect(NOTICE_KINDS.part.range).toBeLessThanOrEqual(10);
    expect(REACTIONS.leanIn.needs).toBe('feet');
    const ctx = (distance) => ({ distance, own: false, can: () => true, current: null, dark: 0 });
    expect(reactionTo({ kind: 'part', strength: 1 }, ctx(2), {}, () => 0)?.type).toBe('leanIn');
    expect(reactionTo({ kind: 'part', strength: 1 }, ctx(8), {}, () => 0)).toBeNull();
  });
});

describe('at the bench', () => {
  /** A bench with a stand-in game: no panel in the DOM, a camera, the girls and the HUD as spies. */
  const benchWith = (unit, kind) => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.05, 100);
    scene.add(camera);
    const carried = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    camera.add(carried);
    const game = {
      scene,
      camera,
      notice: vi.fn(),
      companions: [{ voice: { onPart: vi.fn() } }],
      notebook: { note: vi.fn() },
      hud: { toast: vi.fn() },
      audioHub: { useCue: vi.fn() },
      world: { layout: { bench: { x: 10, z: 5, yaw: 0, length: 2, height: 0.9 } }, heightAt: () => 0 },
    };
    const bench = Object.assign(Object.create(Bench.prototype), { game, params: { ...P }, unit, job: new BenchJob(kind, P), page: 0, row: 0, held: null, partModel: null, laid: null, hidden: [], el: { classList: { toggle: () => {} } }, render: () => {} });
    bench.job.index = bench.job.def.steps.findIndex((s) => s.inspect);
    return { bench, game, camera, carried };
  };
  const unitWith = (o) => ({ id: 'red', engine: engine(o), quad: { faults: faults(0.9, 0.9), filter: { clog: 0.9 } } });

  it('the look step holds the old part up in front of you instead of a toast, hiding what you carry, and the girls are told', () => {
    for (const [job, part, kind] of [['plug', 'plug', 'rich'], ['filter', 'filter', 'caked'], ['topEnd', 'piston', 'seized'], ['chain', 'chain', 'drooping']]) {
      const { bench, game, camera, carried } = benchWith(unitWith({ fouling: 1, seized: true }), job);
      bench.handle(bench.job.press(), true);
      expect(game.hud.toast, job).not.toHaveBeenCalled();
      expect(bench.held.reading).toMatchObject({ part, kind });
      expect(bench.partModel.parent).toBe(camera);
      expect(bench.partModel.position.toArray()).toEqual(HELD[`${part}Part`].at);
      expect(carried.visible).toBe(false);
      expect(game.notice).toHaveBeenCalledWith('part', expect.any(THREE.Vector3), { key: 'red' });
      expect(game.companions[0].voice.onPart).toHaveBeenCalledWith(part, kind);
    }
  });

  it('put down on the bench, it lies on the bench top and the job carries on to the new part', () => {
    const { bench, game, carried } = benchWith(unitWith({ fouling: 1 }), 'plug');
    bench.handle(bench.job.press(), true);
    const model = bench.partModel;
    bench.putPart('bench');
    expect(bench.held).toBeNull();
    expect(model.parent).toBe(game.scene);
    expect(model.position.y).toBeGreaterThan(0.9);
    expect(carried.visible).toBe(true);
    expect(bench.job.step.id).toBe('fit');
    expect(game.audioHub.useCue).toHaveBeenCalledWith('putDown');
  });

  it('the air filter lies on the bench while you knock it out, and goes once it is seated back in its box', () => {
    const { bench, game } = benchWith(unitWith({}), 'filter');
    bench.game.companions = [];
    bench.handle(bench.job.press(), true);
    const model = bench.partModel;
    bench.putPart('bench');
    expect(model.parent).toBe(game.scene);
    bench.job.startHold(); // knock the muck out
    bench.handle(bench.job.update(5));
    bench.handle(bench.job.releaseHold());
    bench.job.startHold(); // blow it through
    bench.handle(bench.job.update(1.5));
    bench.handle(bench.job.releaseHold());
    expect(bench.job.step.id).toBe('in');
    expect(model.parent).toBe(game.scene);
    bench.handle(bench.job.press()); // seat it back in the box
    expect(model.parent).toBeNull();
  });

  it('the chain goes straight back on the sprocket to be adjusted, not on the bench', () => {
    const { bench } = benchWith(unitWith({}), 'chain');
    bench.handle(bench.job.press(), true);
    const model = bench.partModel;
    bench.putPart('bench');
    expect(model.parent).toBeNull();
    expect(bench.job.step.id).toBe('axle');
  });

  it('put back in, the job stops there with nothing used and nothing put right', () => {
    const { bench, game } = benchWith(unitWith({ fouling: 1 }), 'plug');
    bench.handle(bench.job.press(), true);
    const model = bench.partModel;
    bench.putPart('back');
    expect(bench.job).toBeNull();
    expect(model.parent).toBeNull();
    expect(bench.unit.engine.fouling).toBe(1);
    expect(game.hud.toast).toHaveBeenCalledWith('The old plug went back in as it was');
  });

  it('the console\'s part holds one up with no job behind it, turns it to the light, and puts it away', () => {
    const { bench, camera } = benchWith(null, 'plug');
    bench.job = null;
    expect(bench.debugHoldPart('chain')).toMatch(/chain, drooping/);
    expect(bench.partModel.parent).toBe(camera);
    expect(() => bench.debugHoldPart('chain', 'shiny')).toThrow(/snug/);
    bench.debugHoldPart('piston', 'light');
    expect(bench.held.reading.kind).toBe('light');
    bench.update(1);
    expect(bench.partModel.userData.spin.rotation.y).not.toBe(0);
    expect(bench.debugHoldPart('down')).toBe('Put away');
    expect(bench.partModel).toBeNull();
    expect(bench.game.hud.toast).not.toHaveBeenCalled();
  });

  it('W and S pick between the two, and E does it; nothing else moves on while you hold it', () => {
    const { bench } = benchWith(unitWith({ fouling: 1 }), 'plug');
    bench.game.player = { moveEnabled: false };
    bench.handle(bench.job.press(), true);
    const keys = (...codes) => ({ takeWheelSteps: () => {}, wasPressed: (c) => codes.includes(c), isDown: () => false });
    bench.handleInput(keys('KeyS'));
    expect(bench.row).toBe(1);
    bench.handleInput(keys('KeyE'));
    expect(bench.job).toBeNull(); // back in
  });
});
