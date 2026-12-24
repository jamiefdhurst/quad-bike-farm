import { describe, it, expect, vi } from 'vitest';
import { use } from './helpers/fetched.js';
import { Faults, DEFAULT_FAULT_PARAMS as FP } from '../src/vehicle/faults.ts';
import { Workshop } from '../src/workshop/workshop.ts';
import { HandJob, HAND, jobSpec } from '../src/workshop/handJob.ts';
import { DEFAULT_BENCH_PARAMS, finishJob } from '../src/workshop/benchJobs.ts';
import { ToolKit } from '../src/items/toolKit.ts';

// The toolbox's carb clean in the yard (#1460): the same steps by hand as at the bench, left rough until the bench, as it always was.
describe("the toolbox's carb clean, by hand in the yard", () => {
  const host = () => {
    const f = new Faults({ ...FP }, () => 0.3);
    f.begin('carb');
    f.levels.carb = 0.8;
    const toast = vi.fn();
    const kit = new ToolKit();
    const ws = Object.create(Workshop.prototype);
    ws.unit = { quad: { faults: f } };
    ws.game = { spares: { has: () => true }, hud: { toast }, companions: [], toolBoard: { kit, panelWhyNot: () => null } };
    ws.render = vi.fn();
    ws.close = vi.fn();
    const started = [];
    ws.game.bench = { params: DEFAULT_BENCH_PARAMS, say: vi.fn(), hand: { specFor: (u, kind) => jobSpec('farm300', kind), start: (u, job, spec, o) => started.push({ job, spec, o }) } };
    const finish = () => {
      const { job, spec } = started.at(-1);
      const h = new HandJob(job, spec);
      for (let guard = 0; h.step && guard < 20; guard++) {
        const a = h.act;
        use(h, a.with === HAND ? null : a.with, a.on);
        if (h.holding) for (let t = 0; t < h.job.needSeconds + 0.05; t += 1 / 60) h.update(1 / 60);
        if (h.holding) h.release();
      }
      return finishJob(job, { faults: f }, DEFAULT_BENCH_PARAMS);
    };
    return { ws, f, kit, toast, started, finish };
  };

  it('starts the carb clean by hand in the yard and leaves it rough, as the old quick clean did', () => {
    const { ws, f, kit, started, finish } = host();
    kit.put('crossScrewdriver', 'box');
    ws.repair('carb');
    expect(started[0].job.kind).toBe('carb');
    expect(started[0].job.rough).toBe(true);
    expect(started[0].o).toEqual({ yard: true });
    expect(finish()).toBe('Gave the carb a clean where it stands: better, not perfect');
    expect(f.started.carb).toBe(true); // a little left until the bench
    expect(f.levels.carb).toBe(FP.fieldFixLevel);
  });

  it("wants the cross-head screwdriver in the box, as it lives on the tool board", () => {
    const { ws, kit, toast, started } = host();
    expect(kit.place('crossScrewdriver')).toBe('board');
    ws.repair('carb');
    expect(started).toEqual([]);
    expect(toast).toHaveBeenCalledWith("The float bowl's screws want the cross-head screwdriver: fetch it from the tool board and put it in the box", 3);
  });

  it('the bench still cleans it for good', () => {
    const f = new Faults({ ...FP }, () => 0.3);
    f.begin('carb');
    const job = { kind: 'carb', botched: false, flaws: [] };
    finishJob(job, { faults: f }, DEFAULT_BENCH_PARAMS);
    expect(f.started.carb).toBeFalsy();
  });
});
