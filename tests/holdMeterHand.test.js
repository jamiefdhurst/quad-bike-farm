import { beforeAll, describe, expect, it } from 'vitest';
import { vehiclesFor } from './helpers/partReach.js';
import { frame, playStandIn, readGuide, readyFor, settle, takeTool } from './helpers/playByHand.js';

// The meter by the prompt on a job by hand (#2187), in the play-by-hand stand-in (tests/helpers/playByHand.js): the Farm 300 at the bench,
// E held on the float bowl's screws as you would hold it, and what the HUD is given each frame. Jamie, 24 December 2026: "I don't know how
// long I'm suppsoed to do it for - we should have a meter shown on the screen somewhere that shows where "good" is".

const FRAME = 1 / 20;
let built;
beforeAll(async () => {
  [built] = await vehiclesFor(['farm300']);
});

/** The stand-in with job `kind` begun by hand at the bench and played to the step `stepId`, its tool in your hands; the HUD's meter kept on `s.meter`. */
function upTo(kind, stepId) {
  const s = playStandIn(built);
  s.meter = undefined;
  s.game.hud.setMeter = (m) => (s.meter = m);
  readyFor(s, kind);
  s.bench.unit = s.unit;
  s.bench.job = null;
  s.bench.begin(kind);
  if (s.bench.unit) s.bench.close();
  settle(s, 0.6); // the toolbox's trays swing open for the job, as playAtBench lets them
  for (let n = 0; n < 12 && s.host.hand?.step?.id !== stepId; n++) s.host.debugStep();
  expect(s.host.hand?.step?.id).toBe(stepId);
  const g = readGuide(s);
  if (g.tool) expect(takeTool(s, g.tool)).toBeNull();
  frame(s);
  return s;
}

/** E pressed on part `key` and held until `until(job)`, a frame at a time as the game runs them. */
function holdOn(s, key, until) {
  const item = s.itemFor(key);
  s.keys.add('KeyE');
  item.interact();
  for (let t = 0; t < 10 && s.host.hand && !until(s.host.hand.job); t += FRAME) {
    item.hold(FRAME);
    frame(s);
  }
}

describe('the meter on a job by hand (#2187)', () => {
  it('doing the float bowl screws up: loose at a quarter, good in the window, gone with the thread stripped past its end', () => {
    const s = upTo('carb', 'tight');
    const job = s.host.hand.job;
    const [need, limit] = [job.needSeconds, job.limitSeconds];
    holdOn(s, 'floatBowl', (j) => j.held >= need / 4);
    expect(s.meter).toMatchObject({ kind: 'hold', zone: 'short', word: 'Loose' });
    expect(s.meter.band[0]).toBeCloseTo(s.meter.past * (need / limit), 6); // the window's start where the need is, along the bar
    expect(s.meter.fill).toBeGreaterThan(0);
    expect(s.meter.fill).toBeLessThan(s.meter.band[0]);
    holdOn(s, 'floatBowl', (j) => j.held >= (need + limit) / 2);
    expect(s.meter).toMatchObject({ zone: 'good', word: 'Good' });
    expect(s.meter.fill).toBeGreaterThan(s.meter.band[0]);
    expect(s.meter.fill).toBeLessThan(s.meter.band[1]);
    expect(s.meter.band[1]).toBe(s.meter.past); // too far from the window's end to the bar's
    holdOn(s, 'floatBowl', (j) => j.step?.id !== 'tight');
    expect(job.flaws.map((f) => f.step)).toContain('tight'); // held past its end: done up too tight
    // The step is over, but the meter stays a moment while E is down, striped past the window, so you see why.
    expect(s.meter).toMatchObject({ kind: 'hold', zone: 'over', word: 'Too tight' });
    expect(s.meter.fill).toBeGreaterThan(s.meter.past);
    const P = s.host.meterParams;
    for (let t = 0; t < P.overShow * 0.8; t += FRAME) frame(s);
    expect(s.meter).toMatchObject({ zone: 'over' });
    for (let t = 0; t < P.overShow * 0.4; t += FRAME) frame(s);
    expect(s.meter).toBeNull(); // and then it goes
  });

  it('past the window, letting go takes the meter away at once', () => {
    const s = upTo('carb', 'tight');
    holdOn(s, 'floatBowl', (j) => j.step?.id !== 'tight');
    expect(s.meter).toMatchObject({ zone: 'over' });
    s.keys.delete('KeyE');
    frame(s);
    expect(s.meter).toBeNull();
  });

  it('goes the frame E is let go, and never shows with a screen open', () => {
    const s = upTo('carb', 'tight');
    const need = s.host.hand.job.needSeconds;
    holdOn(s, 'floatBowl', (j) => j.held >= need / 2);
    expect(s.meter).toMatchObject({ zone: 'short' });
    document.body.className = 'manual-open'; // the workshop manual open over the game, as manualHost.ts marks it
    holdOn(s, 'floatBowl', (j) => j.held >= need * 0.7);
    expect(s.meter).toBeNull();
    document.body.className = '';
    s.game.player.lookEnabled = false; // a girl's wheel, the tool board's or the bench's menu takes the look
    holdOn(s, 'floatBowl', (j) => j.held >= need * 0.8);
    expect(s.meter).toBeNull();
    s.game.player.lookEnabled = true;
    // The screens that open over the game with neither a page class nor the look taken: the map, the bucket list, the controls help, the
    // debug panel, the console and photo mode, each as the game says it is open.
    const screens = [
      [s.game, 'farmMap', { isOpen: true }], [s.game.hud, 'bucketOpen', true], [s.game.hud, 'helpOpen', true],
      [s.game, 'debugGui', { visible: true }], [s.game, 'console', { visible: true }], [s.game, 'photos', { modeActive: true }],
    ];
    let at = 0.8;
    for (const [on, key, open] of screens) {
      const was = on[key];
      on[key] = open;
      at += 0.01;
      holdOn(s, 'floatBowl', (j) => j.held >= need * at);
      expect(s.meter, key).toBeNull();
      on[key] = was;
    }
    holdOn(s, 'floatBowl', (j) => j.held >= need * 0.9);
    expect(s.meter).toMatchObject({ kind: 'hold' });
    s.keys.delete('KeyE');
    frame(s);
    expect(s.meter).toBeNull();
  });

  it('a hold with no window fills to its end with no band', () => {
    const s = upTo('carb', 'bowl');
    holdOn(s, 'floatBowl', (j) => j.held >= j.needSeconds / 2);
    expect(s.meter).toMatchObject({ kind: 'hold', band: null, past: null, zone: null });
    expect(s.meter.fill).toBeCloseTo(0.5, 1);
  });

  it("setting the idle: where the screw is along its travel, its stock mark and its stops, while E is held", () => {
    const s = upTo('idleUp', 'turn');
    holdOn(s, 'idleScrew', (j) => j.clicks >= 2);
    expect(s.meter).toMatchObject({ kind: 'turn', stops: [true, true] });
    expect(s.meter.stock).toBeGreaterThan(0); // stock is above the bottom of its travel
    expect(s.meter.stock).toBeLessThan(1);
    expect(s.meter.fill).toBeGreaterThan(s.meter.stock); // two clicks in from where it was dealt, at the bottom of its range
    expect(s.meter.fill).toBeLessThan(1);
    s.keys.delete('KeyE');
    frame(s);
    expect(s.host.hand?.job.waiting).toBe(true); // the job stays on for you to listen (#2186)
    expect(s.meter).toBeNull(); // but the meter is the hold's, and goes with it
  });
});

