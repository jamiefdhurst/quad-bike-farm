import { describe, it, expect, vi } from 'vitest';
import { use } from './helpers/fetched.js';
import { HandJob, HAND, JOB_SPECS, jobSpec, specProblems, DEFAULT_HAND_JOB_PARAMS } from '../src/workshop/handJob.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS, finishJob } from '../src/workshop/benchJobs.ts';
import { KIT_YARD_KINDS, kitWhyNot, showSilencer, silencerParts } from '../src/workshop/kitYardSteps.ts';
import { groupOf } from '../src/workshop/benchMenu.ts';
import { PodRack } from '../src/vehicle/pods.ts';
import { Workshop } from '../src/workshop/workshop.ts';
import { ToolKit } from '../src/items/toolKit.ts';
import { captureVehicle, restoreVehicle } from '../src/farm/farmState.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { FuelSystem } from '../src/vehicle/fuelSystem.ts';
import { Sump } from '../src/vehicle/sump.ts';
import { TyreSet, newTyres } from '../src/vehicle/tyres.ts';
import { AirFilter } from '../src/vehicle/airFilter.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { MotWear } from '../src/farm/mot.ts';
import { FarDetail } from '../src/world/farDetail.ts';
import { stream } from '../src/core/random.ts';

// The toolbox's kit jobs by hand (#1615): the silencer taken off and put back, and an analogue or digital pod fitted or taken off.

const DIESELS = ['hartley', 'yak', 'crag', 'vauclair'];
const plenty = () => ({ count: () => 9, take: () => {}, has: () => true });
const job = (id, kind, spec = jobSpec(id, kind)) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, plenty()), spec);
const types = (events) => events.map((e) => e.type);
const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]);
const PODS = ['podAnalogue', 'podDigital', 'podOff'];

function hold(h, seconds, keep = false) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(...h.update(1 / 60));
  if (!keep) out.push(...h.release());
  return out;
}
function stepRight(h) {
  const a = h.act;
  const out = use(h, a.with === HAND ? null : a.with, a.on);
  if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
  return { out, used: `${a.with}@${a.on}` };
}
function doRight(h) {
  const out = [];
  const used = [];
  for (let guard = 0; h.step && guard < 20; guard++) {
    const r = stepRight(h);
    out.push(...r.out);
    used.push(r.used);
  }
  return { out, used };
}
function upTo(id, kind, step) {
  const h = job(id, kind);
  for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
  return h;
}
function overdo(h) {
  const a = h.act;
  use(h, a.with === HAND ? null : a.with, a.on);
  return hold(h, 3);
}

describe('every vehicle with these jobs has them in its job spec (#1615)', () => {
  it('the silencer off and on on every petrol vehicle with a silencer, the pods on every one whose model has a pod mount', async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    for (const { id, spec, model } of await buildAllModels()) {
      const petrol = !spec.engine.compressionIgnition;
      for (const kind of ['silencerOff', 'silencerOn']) expect(!!jobSpec(id, kind), `${id} ${kind}`).toBe(petrol && !!model.getObjectByName('silencer'));
      for (const kind of PODS) expect(!!jobSpec(id, kind), `${id} ${kind}`).toBe(!!model.userData.podMount);
      // The pieces that come off with the silencer are named and sit on it (none of the body or the pipe): within 0.1 m of the can's bounds.
      const parts = silencerParts(model);
      if (parts[0]?.isMesh) {
        const { Box3 } = await import('three');
        model.updateWorldMatrix(true, true);
        const box = new Box3().setFromObject(parts[0]).expandByScalar(0.1);
        for (const o of parts.slice(1)) expect(box.containsBox(new Box3().setFromObject(o)), `${id} ${o.name}`).toBe(true);
      }
      // Every part the jobs name is on the model: the silencer, and the pod's clamp at the pod mount.
      for (const kind of KIT_YARD_KINDS) for (const a of Object.values(jobSpec(id, kind)?.steps ?? {})) expect(model.getObjectByName(jobSpec(id, kind).parts[a.on].node), `${id} ${kind} ${a.on}`).toBeTruthy();
    }
    expect(having('silencerOff').filter((id) => DIESELS.includes(id))).toEqual([]);
    expect(having('podOff')).toContain('rusty'); // the barn find's quad takes a pod at the bench, as any quad does
    expect(specProblems()).toEqual([]);
  });

  it('each is on the bench menu, in a group', () => {
    for (const kind of KIT_YARD_KINDS) expect(groupOf(kind), kind).not.toBeNull();
  });
});

describe('each job done by hand, on every vehicle that has it (#1615)', () => {
  it('is done to the end and clean', () => {
    for (const kind of KIT_YARD_KINDS) {
      expect(having(kind).length, kind).toBeGreaterThan(0);
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each uses its own tools on its own parts', () => {
    for (const id of having('silencerOff')) {
      expect(doRight(job(id, 'silencerOff')).used, id).toEqual(['spanner10@silencer', 'hand@silencer']);
      expect(doRight(job(id, 'silencerOn')).used, id).toEqual(['hand@silencer', 'spanner10@silencer']);
    }
    for (const id of having('podOff')) {
      for (const kind of ['podAnalogue', 'podDigital']) expect(doRight(job(id, kind)).used, `${id} ${kind}`).toEqual(['hand@podClamp', 'flatScrewdriver@podClamp']);
      expect(doRight(job(id, 'podOff')).used, id).toEqual(['flatScrewdriver@podClamp', 'hand@podClamp']);
    }
    expect(jobSpec('farm300', 'silencerOff').parts.silencer.fixing).toEqual({ size: 10, tool: 'spanner10' });
    expect(jobSpec('hartley', 'podOff').parts.podClamp).toMatchObject({ node: 'podMount', name: 'pod clamp', fixing: { tool: 'flatScrewdriver' } });
  });

  it("a wrong tool slips: the 13 mm on the silencer's bolts, the cross-head in the pod clamp's slot, a spanner on it", () => {
    for (const id of having('silencerOff')) {
      const h = job(id, 'silencerOff');
      expect(types(use(h, 'spanner13', 'silencer')), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(types(upTo(id, 'silencerOn', 'bolts').use('spanner13', 'silencer')), id).toEqual(['slip']);
    }
    for (const id of having('podOff')) {
      expect(types(job(id, 'podOff').use('crossScrewdriver', 'podClamp')), id).toEqual(['slip']);
      expect(types(upTo(id, 'podAnalogue', 'clamp').use('crossScrewdriver', 'podClamp')), id).toEqual(['slip']);
      expect(types(job(id, 'podOff').use('spanner10', 'podClamp')), id).toEqual(['slip']); // a spanner on a screw just slips off
    }
  });

  it("too much force strips the silencer's bolt or cracks the pod's clamp, in its own words, and the job is botched", () => {
    for (const id of having('silencerOn')) {
      const h = upTo(id, 'silencerOn', 'bolts');
      expect(types(overdo(h)), id).toContain('stripped');
      expect(h.job.botched, id).toBe(true);
      expect(h.strippedText, id).toMatch(/bolt's thread has stripped: the silencer will rattle and blow/);
    }
    for (const id of having('podAnalogue')) {
      const h = upTo(id, 'podAnalogue', 'clamp');
      expect(overdo(h).find((e) => e.type === 'forced')?.text, id).toMatch(/clamp has cracked/);
      expect(h.job.botched, id).toBe(true);
    }
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    for (const id of having('silencerOff')) {
      const off = job(id, 'silencerOff');
      expect(early(off, null, 'silencer'), id).toBe("Undo the silencer's bolts first");
      expect(off.step.id, id).toBe('bolts'); // nothing went
      expect(early(job(id, 'silencerOn'), 'spanner10', 'silencer'), id).toBe('Offer the silencer up first');
    }
    for (const id of having('podOff')) {
      expect(early(job(id, 'podDigital'), 'flatScrewdriver', 'podClamp'), id).toBe('Sit the pod on its mount first');
      expect(early(job(id, 'podOff'), null, 'podClamp'), id).toBe('Undo its clamp first');
    }
  });
});

describe('what each job leaves (#1615)', () => {
  const done = (id, kind) => {
    const h = job(id, kind);
    doRight(h);
    return h.job;
  };
  const overdone = (id, kind, step) => {
    const h = upTo(id, kind, step);
    overdo(h);
    doRight(h);
    return h.job;
  };

  it('the silencer off and back on; a stripped bolt leaves it blowing', () => {
    const engine = { silencerOff: false, silencerBlown: 0 };
    expect(finishJob(done('farm300', 'silencerOff'), { engine })).toMatch(/^Took the silencer off/);
    expect(engine.silencerOff).toBe(true);
    expect(finishJob(done('farm300', 'silencerOn'), { engine })).toBe('Put the silencer back on');
    expect(engine).toEqual({ silencerOff: false, silencerBlown: 0 });
    engine.silencerOff = true;
    expect(finishJob(overdone('tor', 'silencerOn', 'bolts'), { engine })).toMatch(/a bolt has stripped/);
    expect(engine).toEqual({ silencerOff: false, silencerBlown: DEFAULT_BENCH_PARAMS.silencerStrippedBlown });
  });

  it('a pod fitted by its kind, or taken off; a cracked clamp is said', () => {
    const pod = { fit: vi.fn(), off: vi.fn(() => 'digital') };
    expect(finishJob(done('farm300', 'podAnalogue'), { pod })).toBe('The analogue pod is fitted');
    expect(pod.fit).toHaveBeenLastCalledWith('analogue');
    expect(finishJob(overdone('hartley', 'podDigital', 'clamp'), { pod })).toMatch(/^The digital pod is on, but its clamp has cracked/);
    expect(pod.fit).toHaveBeenLastCalledWith('digital');
    expect(finishJob(done('hartley', 'podOff'), { pod })).toBe('The digital pod is off and back in the toolbox');
  });

  it('the silencer is shown or hidden on the model, its merged copy woken first', () => {
    const can = { name: 'silencer', visible: true, userData: {} };
    const tip = { name: 'silencerTip', visible: true, userData: {} };
    const pipe = { name: 'exhaustPipe', visible: true, userData: {} };
    const model = { userData: {}, getObjectByName: (n) => (n === 'silencer' ? can : null), traverse: (f) => [can, tip, pipe].forEach(f) };
    const farDetail = { wake: vi.fn() };
    showSilencer(model, false, farDetail);
    expect([can.visible, tip.visible, pipe.visible]).toEqual([false, false, true]); // its tip with it, the pipe left
    expect(farDetail.wake).toHaveBeenCalledWith(model); // its merged copy put back first, or it stays drawn
    showSilencer(model, false, farDetail);
    expect(farDetail.wake).toHaveBeenCalledTimes(1);
    showSilencer(model, true);
    expect([can.visible, tip.visible]).toEqual([true, true]);
    // A model standing in a group (the mini moto's) is merged under that group, the scene's child: that is what is woken.
    const scene = { parent: null };
    const holder = { parent: scene };
    const inner = { ...model, userData: {}, parent: holder };
    showSilencer(inner, false, farDetail);
    expect(farDetail.wake).toHaveBeenLastCalledWith(holder);
    expect(() => showSilencer(null, false)).not.toThrow();
  });
});

describe("a bodged can comes off with the silencer it is clamped over (#1615)", () => {
  it('is hidden while the silencer is off, and back once it is on', async () => {
    const { setBodges } = await import('../src/vehicle/bodgeModel.ts');
    const lens = { emissive: { setHex: () => {} } };
    const model = { userData: { bodges: { can: { visible: false }, bar: { visible: false, userData: { lensMaterial: lens, haloMaterial: {} } }, box: { visible: false, userData: {} } } } };
    const bodges = { has: (k) => k === 'exhaust', barOn: false, barLevel: 0 };
    setBodges(model, bodges);
    expect(model.userData.bodges.can.visible).toBe(true);
    setBodges(model, bodges, true);
    expect(model.userData.bodges.can.visible).toBe(false);
  });
});

describe('why a job cannot start (#1615)', () => {
  const unit = (over = {}) => ({ id: 'a', engine: { params: {}, silencerOff: false }, quad: { model: { userData: { podMount: {} } } }, ...over });

  it("a diesel's silencer stays on, and one already off or on is said", () => {
    expect(kitWhyNot('silencerOff', unit({ engine: { params: { runsOnDiesel: true } } }))).toBe("A diesel's silencer stays on");
    expect(kitWhyNot('silencerOff', unit({ engine: { params: {}, silencerOff: true } }))).toBe('The silencer is already off');
    expect(kitWhyNot('silencerOn', unit())).toBe('The silencer is already on');
    expect(kitWhyNot('silencerOff', unit())).toBeNull();
  });

  it('a pod goes on from the toolbox onto a vehicle with none, and comes off one with one', () => {
    const rack = new PodRack(['a', 'b']);
    expect(kitWhyNot('podAnalogue', unit(), rack)).toBeNull();
    expect(kitWhyNot('podOff', unit(), rack)).toBe('There is no pod on it');
    rack.fit('digital', 'b');
    expect(kitWhyNot('podDigital', unit(), rack)).toBe('The digital pod is on another vehicle');
    rack.fit('analogue', 'a');
    expect(kitWhyNot('podDigital', unit(), rack)).toBe("There's already the analogue pod on it");
    expect(kitWhyNot('podOff', unit(), rack)).toBeNull();
    expect(kitWhyNot('podOff', unit({ quad: { model: { userData: {} } } }), rack)).toBe('Nowhere to mount a pod on this one');
  });
});

describe("the toolbox's buttons start each job by hand in the yard (#1615)", () => {
  const host = (model = 'farm300', rack = new PodRack(['u1'])) => {
    const toast = vi.fn();
    const kit = new ToolKit();
    for (const id of ['spanner10', 'flatScrewdriver']) kit.put(id, 'box');
    const ws = Object.create(Workshop.prototype);
    ws.unit = { id: 'u1', model, spec: {}, quad: { model: { userData: { podMount: {} } }, liftSeat: null, fuel: { params: {} }, faults: { started: {}, caps: {} } }, engine: { params: {}, silencerOff: false, silencerBlown: 0, scuff: 0 } };
    ws.game = { spares: plenty(), hud: { toast }, companions: [], podRack: rack, toolBoard: { kit, panelWhyNot: () => null } };
    ws.render = vi.fn();
    ws.close = vi.fn();
    const started = [];
    ws.game.bench = { params: DEFAULT_BENCH_PARAMS, say: vi.fn(), hand: { specFor: (u, kind) => jobSpec(u.model, kind), start: (u, j, spec, o) => started.push({ kind: j.kind, o }) } };
    return { ws, kit, toast, started };
  };

  it('the silencer button takes it off or puts it back by hand; the pod buttons fit either pod or take one off', () => {
    const { ws, started } = host();
    ws.toggleSilencer();
    ws.unit.engine.silencerOff = true;
    ws.toggleSilencer();
    ws.startPod('fit', 'analogue');
    ws.startPod('fit', 'digital');
    ws.game.podRack.fit('analogue', 'u1');
    ws.startPod('off');
    expect(started.map((s) => s.kind)).toEqual(['silencerOff', 'silencerOn', 'podAnalogue', 'podDigital', 'podOff']);
    expect(started.every((s) => s.o.yard)).toBe(true);
    expect(ws.unit.engine.silencerOff).toBe(true); // nothing changes until the job is done
  });

  it('a pod on another vehicle, or none to take off, is said; a tool not in the box is named', () => {
    const rack = new PodRack(['u1', 'u2']);
    rack.fit('digital', 'u2');
    const { ws, kit, toast, started } = host('farm300', rack);
    ws.startPod('fit', 'digital');
    ws.startPod('off');
    kit.put('flatScrewdriver', 'board');
    ws.startPod('fit', 'analogue');
    expect(started).toEqual([]);
    expect(toast.mock.calls.map((c) => c[0])).toEqual(['The digital pod is on another vehicle', 'There is no pod on it', expect.stringMatching(/flat screwdriver/)]);
  });
});

describe('a silencer taken off is still off the model after a reload (#1615)', () => {
  it('is hidden on the freshly dealt model as the save is put back', () => {
    const can = { name: 'silencer', visible: true, userData: {} };
    const unit = () => ({
      dealtIdle: 1450,
      engine: new EngineModel({ strokes: 4 }, { random: stream(1, 'test') }),
      quad: {
        model: { userData: {}, getObjectByName: (n) => (n === 'silencer' ? can : null), traverse: (f) => f(can) },
        usage: { hours: 1, odoMiles: 1 },
        faults: new Faults(undefined, stream(1, 'test')),
        fuel: new FuelSystem({ tankCapacity: 10, bowlCapacity: 0.1, startLitres: 6, reserveLitres: 1 }),
        sump: new Sump({ level: 0.8 }),
        tyres: new TyreSet(newTyres(4)),
        filter: new AirFilter(),
        quirks: new QuirkSet([], undefined, stream(1, 'test')),
        motWear: new MotWear(),
      },
      mud: { state: { body: 0, wheels: 0, wet: 0, washed: 0 } },
    });
    const a = unit();
    a.engine.silencerOff = true;
    const b = unit();
    restoreVehicle(b, JSON.parse(JSON.stringify(captureVehicle(a))));
    expect(b.engine.silencerOff).toBe(true);
    expect(can.visible).toBe(false);
  });
});

describe('a silencer taken off stays off when far detail brings the small parts back (#1615)', () => {
  it('is left hidden, while the parts far detail hid come back', () => {
    const can = { name: 'silencer', visible: true, userData: {} };
    const tip = { name: 'silencerTip', visible: true, userData: {} };
    const bolt = { name: 'bolt', visible: true, userData: {} };
    const model = { userData: {}, getObjectByName: (n) => (n === 'silencer' ? can : null), traverse: (f) => [can, tip, bolt].forEach(f) };
    // Far away, far detail hid the small parts (the can, its tip and a bolt); then the silencer was taken off; then you came near.
    const s = { small: [can, tip, bolt] };
    for (const m of s.small) m.visible = false;
    showSilencer(model, false);
    FarDetail.prototype.showSmall.call({ dropSmallShadows: () => {} }, model, s);
    expect([can.visible, tip.visible, bolt.visible]).toEqual([false, false, true]);
    showSilencer(model, true);
    expect([can.visible, tip.visible]).toEqual([true, true]);
  });
});

