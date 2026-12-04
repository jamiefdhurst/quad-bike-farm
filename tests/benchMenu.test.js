import { describe, it, expect } from 'vitest';
import { JOB_GROUPS, benchTools, groupOf, menuRows, pointAtGroup, shownGroup, stepGroup, stepRow, stepTool } from '../src/workshop/benchMenu.js';
import { JOBS, JOB_KINDS, ENGINE_JOB_KINDS } from '../src/workshop/benchJobs.js';
import { SHED_JOB_KINDS } from '../src/workshop/shedJobs.js';
import { Bench } from '../src/workshop/bench.js';
import { PUT_CHOICES } from '../src/workshop/heldPart.js';

// The bench menu's groups, moving and pointing (#394), and the tool slot on a step.

const EVERY = [...JOB_KINDS, ...SHED_JOB_KINDS, ...ENGINE_JOB_KINDS, 'chargeOn', 'chargeOff', 'snowBlade', 'snowBladeOff'];

describe('the groups', () => {
  it('are engine, wheels and brakes, electrics, body and tuning, in that order', () => {
    expect(JOB_GROUPS.map((g) => g.name)).toEqual(['Engine', 'Wheels and brakes', 'Electrics', 'Body', 'Tuning']); // tuning #1470
  });

  it('hold every bench and shed-kit job, and every other job in JOBS, exactly once', () => {
    for (const kind of [...EVERY, ...Object.keys(JOBS)]) expect(groupOf(kind), kind).not.toBeNull();
    const listed = JOB_GROUPS.flatMap((g) => g.kinds);
    expect(new Set(listed).size).toBe(listed.length);
    for (const kind of listed) expect(JOBS[kind], kind).toBeDefined();
  });

  it('put the shed kit\'s jobs and the engine swaps on the one menu, under their groups', () => {
    const rows = menuRows({ kinds: EVERY });
    for (const kind of [...SHED_JOB_KINDS, ...ENGINE_JOB_KINDS]) expect(rows.some((r) => r.kind === kind && r.group === groupOf(kind)), kind).toBe(true);
    expect(rows.find((r) => r.kind === 'pressures').group).toBe('wheels');
    expect(rows.find((r) => r.kind === 'swap').group).toBe('engine');
  });
});

describe('the rows', () => {
  it('have the full service at the top, outside the groups, and the other vehicle at the bottom', () => {
    const rows = menuRows({ kinds: EVERY, service: true, other: true });
    expect(rows[0]).toEqual({ service: true });
    expect(rows[0].group).toBeUndefined();
    expect(rows.at(-1)).toEqual({ other: true });
    const groups = rows.slice(1, -1).map((r) => r.group);
    expect([...new Set(groups)]).toEqual(['engine', 'wheels', 'electrics', 'body']); // each group's jobs together, in order
  });

  it('leave the full service out when the vehicle has none', () => {
    expect(menuRows({ kinds: ['plug'] })).toEqual([{ kind: 'plug', group: 'engine' }]);
  });
});

describe('moving through the menu', () => {
  const rows = menuRows({ kinds: ['plug', 'carb', 'tyre', 'chargeOn', 'tarp'], service: true });

  it('W and S step a row at a time, running on from one group into the next and wrapping round', () => {
    expect(rows.map((r) => r.kind ?? 'service')).toEqual(['service', 'plug', 'carb', 'tyre', 'chargeOn', 'tarp']);
    expect(stepRow(rows, 0, 1)).toBe(1); // from the full service down into the engine's jobs
    expect(stepRow(rows, 2, 1)).toBe(3); // the engine's last job runs on into wheels and brakes
    expect(rows[3].group).toBe('wheels');
    expect(stepRow(rows, 5, 1)).toBe(0);
    expect(stepRow(rows, 0, -1)).toBe(5);
  });

  it('the arrows jump to the first job of the next or last group, skipping one with nothing in it', () => {
    expect(stepGroup(rows, 1, 'engine', 1)).toEqual({ row: 3, group: 'wheels' });
    expect(stepGroup(rows, 4, 'electrics', 1)).toEqual({ row: 5, group: 'body' });
    expect(stepGroup(rows, 5, 'body', 1)).toEqual({ row: 1, group: 'engine' });
    expect(stepGroup(rows, 1, 'engine', -1)).toEqual({ row: 5, group: 'body' });
    const sparse = menuRows({ kinds: ['plug', 'tarp'] });
    expect(stepGroup(sparse, 0, 'engine', 1)).toEqual({ row: 1, group: 'body' }); // wheels and electrics are empty
  });

  it('from the full service the arrows go on from the group shown', () => {
    expect(stepGroup(rows, 0, 'wheels', 1)).toEqual({ row: 4, group: 'electrics' });
    expect(shownGroup(rows, 0, 'wheels')).toBe('wheels');
    expect(shownGroup(rows, 3, 'engine')).toBe('wheels');
  });

  it('pointing at a group\'s tab picks its first job; an empty group\'s tab picks nothing', () => {
    expect(pointAtGroup(rows, 'electrics')).toEqual({ row: 4, group: 'electrics' });
    expect(pointAtGroup(menuRows({ kinds: ['plug'] }), 'body')).toBeNull();
  });
});

// The bench itself with a stand-in game (game.js is never built in tests), and a stand-in element for what the pointer is over.
function bench(kinds = ['plug', 'carb', 'tyre', 'tarp']) {
  const begun = [];
  const b = Object.assign(Object.create(Bench.prototype), {
    game: {},
    unit: { id: 'red' },
    job: null,
    held: null,
    row: 0,
    group: 'engine',
    renders: 0,
    kindsFor: () => kinds,
    servicePlanFor: () => ['plug'],
    otherUnit: () => null,
    startService: () => begun.push('service'),
  });
  b.render = () => b.renders++;
  b.begin = (kind) => begun.push(kind);
  return { b, begun };
}
const over = (data) => ({ closest: (sel) => (sel === '[data-row]' && 'row' in data ? { dataset: { row: String(data.row) } } : sel === '[data-group]' && 'group' in data ? { dataset: { group: data.group } } : null) });
const keys = (...codes) => ({ takeWheelSteps: () => {}, wasPressed: (c) => codes.includes(c), isDown: () => false });

describe('the bench menu', () => {
  it('W, S and the arrows move the picked job, and E starts it', () => {
    const { b, begun } = bench();
    b.game.player = {};
    b.handleInput(keys('KeyS'));
    expect(b.row).toBe(1); // the plug, under the full service
    b.handleInput(keys('ArrowRight'));
    expect(b.rowsFor(b.unit)[b.row].kind).toBe('tyre');
    expect(b.group).toBe('wheels');
    b.handleInput(keys('ArrowUp'));
    expect(b.rowsFor(b.unit)[b.row].kind).toBe('carb');
    expect(b.group).toBe('engine');
    b.handleInput(keys('KeyE'));
    expect(begun).toEqual(['carb']);
  });

  it('the full service is the row it opens on, and E on it starts the service', () => {
    const { b, begun } = bench();
    b.game.player = {};
    expect(b.rowsFor(b.unit)[0].service).toBe(true);
    b.handleInput(keys('KeyE'));
    expect(begun).toEqual(['service']);
  });

  it('number keys no longer start a job', () => {
    const { b, begun } = bench();
    b.game.player = {};
    b.handleInput(keys('Digit1', 'Digit2'));
    expect(begun).toEqual([]);
  });

  it('pointing at a row picks it and a click starts it; a click on a tab shows that group', () => {
    const { b, begun } = bench();
    b.point(over({ row: 2 }));
    expect(b.row).toBe(2);
    expect(begun).toEqual([]);
    b.point(over({ group: 'body' }));
    expect(b.group).toBe('engine'); // a tab changes the group only on a click, so crossing it does nothing
    b.point(over({ group: 'body' }), true);
    expect(b.group).toBe('body');
    expect(b.rowsFor(b.unit)[b.row].kind).toBe('tarp');
    b.point(over({ row: 3 }), true);
    expect(begun).toEqual(['tyre']);
  });

  it('a row pointed at again does not draw the menu again', () => {
    const { b } = bench();
    b.point(over({ row: 2 }));
    const n = b.renders;
    b.point(over({ row: 2 }));
    expect(b.renders).toBe(n);
  });

  it('pointing does nothing while a job\'s steps are up', () => {
    const { b, begun } = bench();
    b.job = { step: { kind: 'press' } };
    b.point(over({ row: 2 }), true);
    expect(b.row).toBe(0);
    expect(begun).toEqual([]);
  });

  it('holding up a part, pointing picks where it goes and a click puts it there', () => {
    const { b } = bench();
    const put = [];
    b.held = {};
    b.job = { step: { kind: 'press' } };
    b.putPart = (c) => put.push(c);
    b.point(over({ row: 1 }), true);
    expect(put).toEqual([PUT_CHOICES[1]]);
  });
});

describe('the tool slot', () => {
  it('names the tool a step\'s words name', () => {
    expect(stepTool({ text: 'Undo the mount bolts with the spanner' })).toBe('spanner');
    expect(stepTool({ text: 'Put the jack under the sump to take the engine weight' })).toBe('jack');
    expect(stepTool({ text: 'Set the gap with the feeler gauge: a hair under the thickness of a cigarette card' })).toBe('feeler gauge');
    expect(stepTool({ text: 'Swill the chain in the washer: until it runs clean' })).toBe('parts washer');
  });

  it('takes a tool the step names outright over its words', () => {
    expect(stepTool(JOBS.plug.steps.find((s) => s.id === 'out'))).toBe('plug spanner');
  });

  it('names the spanner or screwdriver for a step that undoes or does up a fixing', () => {
    expect(stepTool({ text: 'Undo the nuts and take the wheel off' })).toBe('spanner');
    expect(stepTool({ text: 'Undo the sump bolts and drop the pan' })).toBe('spanner');
    expect(stepTool({ text: 'Do the bowl screws up: snug, not tight' })).toBe('screwdriver');
    expect(stepTool({ text: 'Slacken the clamps and ease the silencer down' })).toBe('screwdriver'); // the silencer's clamps, not the caliper's clamp
  });

  it('is empty for a step that names no tool and no fixing', () => {
    expect(stepTool({ text: 'Pull the plug cap off' })).toBeNull();
    expect(stepTool({ text: 'Screw a new plug from the shelf in by hand' })).toBeNull();
  });

  it('names every tool the jobs ask for, and each one is in the glossary', async () => {
    const tools = benchTools(JOBS);
    expect(tools).toContain('hoist');
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const glossary = readFileSync(join(import.meta.dirname, '..', 'docs/glossary.md'), 'utf8');
    for (const t of tools) expect(glossary, t).toMatch(new RegExp(`\\b${t}\\b`));
  });
});
