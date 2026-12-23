import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Bench } from '../src/workshop/bench.ts';
import { DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.ts';
import { LAYOUT } from '../src/world/layout.ts';

// The bench's choice of vehicle, with a stand-in game (game.ts is never built in tests): what it opens on, and the row that swaps to the other one.
const unit = (id, p, extra = {}) => ({
  id,
  label: id,
  name: id,
  engine: { isRunning: false, state: 'off' },
  quad: { position: new THREE.Vector3(p.x, 0, p.z), driver: null, rider: null },
  ...extra,
});
const find = (id, p) => unit(id, p, { barnFind: { ready: false } });

function setup({ parked = [], big = [], rusty = find('rusty', LAYOUT.rusty), plover = find('plover', LAYOUT.plover) } = {}) {
  const game = {
    world: { layout: LAYOUT, heightAt: () => 0 },
    scene: { add: () => {} },
    girlUnits: parked,
    units: [...parked, ...big, rusty, plover].filter(Boolean),
    rustyUnit: rusty,
    ploverUnit: plover,
    player: { position: new THREE.Vector3(LAYOUT.bench.x, 0, LAYOUT.bench.z + 1), moveEnabled: true },
    girlBench: { pendingFor: () => null },
  };
  // Not `new Bench(game)`, which builds its panel in the DOM: the menu's drawing and its jobs are not what is under test, only its last row.
  const bench = Object.assign(Object.create(Bench.prototype), { game, params: { ...DEFAULT_BENCH_PARAMS }, unit: null, job: null, row: 0, render: () => {}, kindsFor: () => [], servicePlanFor: () => [] });
  return { bench, game };
}
const at = (bay) => ({ x: bay.x, z: bay.z });

describe('the bench with the barn finds standing', () => {
  it('opens on a vehicle in the big bay, not on the rusty quad or the old bike', () => {
    const tor = unit('tor', at(LAYOUT.bay2));
    const { bench } = setup({ big: [tor] });
    expect(bench.unitAtBench()).toBe(tor);
  });

  it('opens on the find when the vehicle in the big bay is being cranked, and only asks for it to be switched off when there is nothing else', () => {
    const tor = unit('tor', at(LAYOUT.bay2));
    tor.engine.state = 'cranking'; // was running: a running one is opened on since #2122, below
    const { bench } = setup({ big: [tor], plover: null });
    expect(bench.unitAtBench().id).toBe('rusty');
    const alone = setup({ big: [tor], rusty: null, plover: null });
    expect(alone.bench.unitAtBench()).toBe(tor); // the prompt then says to switch it off
  });

  it('opens on a vehicle left running in the big bay, its four adjustments being made so, and the last row reaches the find (#2122)', () => {
    const tor = unit('tor', at(LAYOUT.bay2));
    tor.engine.isRunning = true;
    tor.engine.state = 'running';
    const { bench } = setup({ big: [tor], plover: null });
    expect(bench.unitAtBench()).toBe(tor);
    expect(bench.otherUnit(tor).id).toBe('rusty');
    expect(bench.otherUnit(bench.otherUnit(tor))).toBe(tor);
  });

  it('opens on the nearest find when nothing is parked', () => {
    const { bench } = setup();
    expect(['rusty', 'plover']).toContain(bench.unitAtBench().id);
  });

  it('offers the other one as the last row, and the row swaps to it and back', () => {
    const tor = unit('tor', at(LAYOUT.bay2));
    const { bench } = setup({ big: [tor], plover: null });
    bench.show(tor);
    const rows = bench.rowsFor(tor);
    expect(rows[rows.length - 1]).toEqual({ other: true });
    bench.pressRow(rows[rows.length - 1]);
    expect(bench.unit.id).toBe('rusty');
    const back = bench.rowsFor(bench.unit);
    expect(back[back.length - 1]).toEqual({ other: true });
    bench.pressRow(back[back.length - 1]);
    expect(bench.unit).toBe(tor);
  });

  it('has no such row with only one thing to work on, or when the other is being cranked', () => {
    const tor = unit('tor', at(LAYOUT.bay2));
    const { bench } = setup({ big: [tor], rusty: null, plover: null });
    expect(bench.rowsFor(tor).some((r) => r.other)).toBe(false);
    const cranking = setup({ big: [tor], plover: null });
    cranking.game.rustyUnit.engine.state = 'cranking'; // was running: a running other is offered since #2122, below
    expect(cranking.bench.rowsFor(tor).some((r) => r.other)).toBe(false);
  });

  it('offers a running other as the last row, its four adjustments being made so (#2122)', () => {
    const tor = unit('tor', at(LAYOUT.bay2));
    const running = setup({ big: [tor], plover: null });
    running.game.rustyUnit.engine.isRunning = true;
    running.game.rustyUnit.engine.state = 'running';
    expect(running.bench.rowsFor(tor).some((r) => r.other)).toBe(true);
    expect(running.bench.otherUnit(tor).id).toBe('rusty');
  });
});
