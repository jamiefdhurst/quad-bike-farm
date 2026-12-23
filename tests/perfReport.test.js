import { describe, expect, it } from 'vitest';
import { LAPTOP, LOCAL_BUDGETS, MEMORY_RAMP_S, RATE_MIN_PLAY_S, allocLists, playCauses, allocSummary, change, combineRuns, incomparable, memoryLists, overBudget, report, verdict } from '../tools/perfReport.mjs';

const spot = (calls, ms, extra = {}) => ({ calls, triangles: 3e6, ms, worstMs: ms * 2, ...extra });

describe('perf report', () => {
  it('keeps the median of each number across runs', () => {
    const m = combineRuns([
      { load: { readyS: 2.0, mb: 30 }, spots: { spawn: spot(2000, 6, { slowest: [{ name: 'a', ms: 1 }] }) } },
      { load: { readyS: 2.4, mb: 30 }, spots: { spawn: spot(2000, 9, { slowest: [{ name: 'b', ms: 1 }] }) } },
      { load: { readyS: 2.2, mb: 30 }, spots: { spawn: spot(2000, 7, { slowest: [{ name: 'c', ms: 1 }] }) } },
    ]);
    expect(m.load.readyS).toBe(2.2);
    expect(m.spots.spawn.ms).toBe(7);
    expect(m.spots.spawn.slowest[0].name).toBe('c'); // from the run nearest the median
  });

  it('calls a change inside the noise the same', () => {
    expect(change(5.1, 5.0, 0.3)).toBe('same'); // within the noise given
    expect(change(4.0, 5.0, 0.3)).toBe('-1, -20%');
    expect(change(5, undefined, 0.3)).toBe('');
  });

  it('says whether a change helped', () => {
    const before = { load: { readyS: 2 }, spots: { spawn: spot(2000, 6) } };
    expect(verdict({ load: { readyS: 2 }, spots: { spawn: spot(1500, 6) } }, before)).toBe('better');
    expect(verdict({ load: { readyS: 2.5 }, spots: { spawn: spot(2000, 6) } }, before)).toBe('worse');
    expect(verdict({ load: { readyS: 2.5 }, spots: { spawn: spot(1500, 6) } }, before)).toBe('mixed');
    expect(verdict({ load: { readyS: 2.1 }, spots: { spawn: spot(2010, 6.8) } }, before)).toBe('same');
  });

  it('flags the local budgets as well as the frame budget', () => {
    const over = overBudget({ load: { readyS: 3 }, spots: { spawn: spot(2700, LOCAL_BUDGETS.ms + 1) } });
    expect(over.some((l) => l.includes('calls'))).toBe(true);
    expect(over.some((l) => l.includes('ms a frame'))).toBe(true);
    expect(over.some((l) => l.includes('to Ready'))).toBe(true);
  });

  it('writes a before-and-after table', () => {
    const t = report({ load: { readyS: 2, mb: 30 }, spots: { spawn: spot(1500, 6) } }, { load: { readyS: 2, mb: 30 }, spots: { spawn: spot(2000, 6) } });
    expect(t).toContain('| spawn | 2,000 → 1,500 (-500, -25%)');
    expect(t).toContain('Overall: better.');
  });

  it('says which load of the farm each side was, so a second load shows against the first (#1897)', () => {
    const first = { load: { readyS: 35.42, mb: 30.1 }, spots: {} };
    const second = { load: { readyS: 33.17, mb: 0.6 }, spots: {}, again: true, query: '' };
    expect(report(second, first)).toContain('Load (the second load against the first load): 35.42 → 33.17 (-2.25, -6%) s to Ready');
    expect(report({ ...second, query: 'nocache' }, second)).toContain('(the second load with ?nocache against the second load)');
    expect(report(second)).toContain('Load (the second load): 33.17 s to Ready');
    expect(report(first, first)).toContain('Load: 35.42');
    expect(incomparable(first, second)).toBe('');
  });

  it('gives the start card\'s shader step beside Ready, the median of the runs, and keeps what the game said of each (#2034)', () => {
    const prep = (ms) => ({ programs: 300, ms, split: { asking: ms / 2 } });
    const run = (readyS, shadersS) => ({ load: { readyS, shadersS, mb: 30, shaderPrep: prep(shadersS * 1000) }, spots: {} });
    const before = combineRuns([run(35, 14), run(36, 16), run(34, 13.5)]);
    expect(before.load.shadersS).toBe(14);
    expect(before.load.shaderPreps.map((p) => p.ms)).toEqual([14000, 16000, 13500]);
    const after = combineRuns([run(28, 6), run(28.5, 6.5)]);
    expect(report(after, before)).toContain('s to Ready, of it 14.00 → 6.25 (-7.75, -55%) s "Preparing shaders…", ');
    expect(report({ load: { readyS: 2, mb: 30 }, spots: {} })).not.toContain('Preparing shaders');
  });

  it('keeps the 1% low and the long frames, and says what caused them', () => {
    const run = (p99, long) => ({ load: {}, spots: { spawn: { ...spot(2000, 6), p99Ms: p99, longFrames: long, causes: [`${p99} ms, drawing`] } } });
    const m = combineRuns([run(10, 0), run(40, 3), run(12, 1)]);
    expect(m.spots.spawn.p99Ms).toBe(12);
    expect(m.spots.spawn.longFrames).toBe(1);
    const t = report(m);
    expect(t).toContain('1% low ms');
    expect(t).toContain('Long frames and what caused them: spawn: 10 ms, drawing / 40 ms, drawing / 12 ms, drawing.');
  });

  // A sampling heap profile's tree: a frame at each node, bytes allocated by that function itself as selfSize.
  const node = (functionName, url, selfSize, children = []) => ({ callFrame: { functionName, url, lineNumber: 9 }, selfSize, children });
  const profile = {
    head: node('(root)', '', 0, [
      node('update', 'http://x/src/game.ts', 0, [
        node('fitBelts', 'http://x/src/vehicle/belts.js', 600 * 1024, [node('BufferGeometry', 'http://x/node_modules/three/build/three.module.js', 2400 * 1024)]),
        node('setValueM4', 'http://x/node_modules/three/build/three.module.js', 1000 * 1024),
      ]),
    ]),
  };

  it('totals what a heap sample allocated, and lists who allocated it', () => {
    const a = allocSummary(profile, { seconds: 2, frames: 2, own: (u) => u.includes('/src/'), top: 15 });
    expect(a.kbFrame).toBe(2000); // 4,000 KB over two frames
    expect(a.mbS).toBeCloseTo((4000 * 1024) / 1e6 / 2);
    expect(a.self[0]).toEqual({ name: 'BufferGeometry node_modules/three/build/three.module.js:10', kbFrame: 1200 });
    // Under the game's own: update has everything, fitBelts what it and three.js did for it; three.js itself is not listed.
    expect(a.under.map((x) => [x.name, x.kbFrame])).toEqual([['update src/game.ts:10', 2000], ['fitBelts src/vehicle/belts.js:10', 1500]]);
    expect(allocLists('spawn', a)).toContain("UNDER THE GAME'S OWN\n  2000.0 KB/f  update src/game.ts:10");
  });

  it('names a dependency pre-bundled in the checkout\'s .vite by its file, without the server\'s port (#2097)', () => {
    const deps = { head: node('(root)', '', 0, [node('Vector3', 'http://localhost:51234/.vite/deps/three.js?v=1a2b', 1024)]) };
    const a = allocSummary(deps, { seconds: 1, frames: 1, own: (u) => u.includes('/src/'), top: 15 });
    expect(a.self[0].name).toBe('Vector3 .vite/deps/three.js:10');
  });

  it('keeps the allocation in the result, before and after, with an over-budget line', () => {
    const run = (kb) => ({ load: {}, spots: {}, alloc: { spawn: { mbS: kb / 16, kbFrame: kb, self: [], under: [] } } });
    const before = combineRuns([run(4400), run(4500)]);
    expect(before.alloc.spawn.kbFrame).toBe(4450);
    const after = combineRuns([run(900)]);
    expect(overBudget(before)).toContain(`allocated spawn: 4,450 KB a frame > ${LOCAL_BUDGETS.allocKb.toLocaleString('en-GB')}`);
    expect(overBudget(after).some((l) => l.startsWith('allocated'))).toBe(false);
    const t = report(after, before);
    expect(t).toContain('Allocated: spawn 278.1 → 56.3 (-221.9, -80%) MB a second, 4,450 → 900 (-3,550, -80%) KB a frame.');
    expect(t).not.toContain('Over budget');
    expect(t).toContain('Overall: better.');
  });

  // The frame's budgets are a target, not a description of today (#1779): changed only on Jamie's word, so a test fails if they move.
  it('holds the frame to the laptop target, 33 ms and 100 ms with --laptop and 14 ms on the Mac', () => {
    expect([LOCAL_BUDGETS.ms, LOCAL_BUDGETS.laptopMs, LOCAL_BUDGETS.laptopWorstMs]).toEqual([14, 33, 100]);
    expect(LAPTOP).toEqual({ throttle: 2, screen: { width: 1920, height: 1080, deviceScaleFactor: 1 } });
  });

  it('reports every spot over the target, however many there are', () => {
    const spots = { spawn: spot(100, 15), yard: spot(100, 20), village: spot(100, 13) };
    expect(overBudget({ spots }).filter((l) => l.includes('ms a frame'))).toEqual(['spawn: 15.0 ms a frame > 14', 'yard: 20.0 ms a frame > 14']);
  });

  it('holds a --laptop run to the laptop frame and its longest frame', () => {
    const m = { throttle: 2, laptop: true, screen: LAPTOP.screen, spots: { spawn: spot(100, 30, { worstMs: 90 }), yard: spot(100, 40, { worstMs: 120 }) } };
    const over = overBudget(m);
    expect(over).toContain('yard: 40.0 ms a frame on the laptop > 33');
    expect(over).toContain('yard: 120.0 ms worst frame on the laptop > 100');
    expect(over.some((l) => l.startsWith('spawn'))).toBe(false); // 30 and 90 are inside, though over the Mac's 14
    expect(over.some((l) => l.includes('calls') || l.includes('triangles'))).toBe(false); // CI's counts are for its own window, not a laptop's
    expect(report(m)).toContain('yard: 40.0 ms a frame on the laptop > 33; yard: 120.0 ms worst frame on the laptop > 100');
    expect(report(m)).toContain('Measured with the CPU slowed 2 times at 1920 by 1080, 1x (`--laptop`');
    // Slowed some other way, it is held to neither: the Mac's 14 would be wrong and so would the laptop's 33.
    expect(overBudget({ throttle: 6, spots: { spawn: spot(100, 80) } }).some((l) => l.includes('ms a frame'))).toBe(false);
  });

  it('refuses to compare results measured with different slowing or screens', () => {
    const mac = { spots: {} }; // from before #1779: the Mac's screen, unslowed
    const macNow = { throttle: 1, screen: { width: 1600, height: 1000, deviceScaleFactor: 2 }, spots: {} };
    const lap = { throttle: 2, laptop: true, screen: LAPTOP.screen, spots: {} };
    expect(incomparable(mac, macNow)).toBe('');
    expect(incomparable(lap, { ...lap })).toBe('');
    expect(incomparable(mac, lap)).toContain('the before was measured with the CPU unslowed at 1600 by 1000, 2x and the after with the CPU slowed 2 times');
    expect(incomparable(lap, { ...lap, throttle: 6, laptop: false })).toContain('slowed 6 times');
    expect(incomparable(macNow, { ...macNow, screen: LAPTOP.screen })).toContain('1920 by 1080');
    expect(incomparable(lap, { ...lap, short: true })).toContain('--short'); // #1899
    expect(incomparable({ ...lap, short: true }, { ...lap, short: true })).toBe('');
  });

  // A minute of play at the spawn (#1799): every long frame's cause as the game names it, kept across runs and tallied without its ms.
  const play = (long, longest, causes) => ({ seconds: 60, frames: 3000, longFrames: long, longestMs: longest, causes });
  it('keeps a minute of play, its long frames and their causes, and holds it to no frame over 33 ms', () => {
    const m = combineRuns([
      { load: {}, spots: {}, play: play(2, 41, [{ ms: 41, cause: 'memory clean-up' }, { ms: 35, cause: 'drawing (30 ms)' }]) },
      { load: {}, spots: {}, play: play(4, 60, [{ ms: 60, cause: 'drawing (52 ms)' }]) },
      { load: {}, spots: {}, play: play(3, 50, []) },
    ]);
    expect(m.play).toMatchObject({ seconds: 60, runs: 3, frames: 3000, longFrames: 3, longestMs: 50 });
    expect(playCauses(m.play.causes)).toEqual([{ cause: 'drawing', count: 2, longestMs: 60 }, { cause: 'memory clean-up', count: 1, longestMs: 41 }]);
    const t = report(m);
    expect(m.play.maxMs).toBe(60);
    expect(t).toContain('Play, 60 s sat at the spawn, the median of 3 runs: 3 of 3,000 frames over 33 ms, the longest 50.0 ms, 60.0 at most in any run.');
    expect(overBudget({ spots: {}, play: play(1, 40, []) })).toContain('play: 1 frame over 33 ms in 60 s, the longest 40.0 ms');
    expect(t).toContain('Their causes, every run: drawing 2×, the longest 60.0 ms; memory clean-up 1×, the longest 41.0 ms.');
    expect(overBudget(m)).toContain('play: 3 frames over 33 ms in 60 s, the longest 50.0 ms');
    expect(overBudget({ spots: {}, play: play(0, 30, []) }).some((l) => l.startsWith('play'))).toBe(false);
    // On the laptop the minute is held to its longest frame, not to none over 33.
    const lap = { throttle: 2, laptop: true, screen: LAPTOP.screen, spots: {} };
    expect(overBudget({ ...lap, play: play(40, 90, []) }).some((l) => l.startsWith('play'))).toBe(false);
    expect(overBudget({ ...lap, play: play(40, 130, []) })).toContain('play: the longest frame 130.0 ms on the laptop > 100');
  });

  it('shows a minute of play before and after', () => {
    const before = { load: {}, spots: {}, play: { ...play(12, 80, [{ ms: 80, cause: 'memory clean-up' }]), runs: 1 } };
    const after = { load: {}, spots: {}, play: { ...play(1, 36, [{ ms: 36, cause: 'a shader was prepared (1 new)' }]), runs: 1 } };
    const t = report(after, before);
    expect(t).toContain('Play, 60 s sat at the spawn: 12 → 1 (-11, -92%) of 3,000 frames over 33 ms, the longest 80.0 → 36.0 (-44.0, -55%) ms.');
    expect(t).toContain('Their causes, every run: a shader was prepared (1 new) 1×');
    expect(t).toContain('Overall: better.');
  });

  it('lists the long frames of the first seconds after the click one by one', () => {
    const m = combineRuns([{ load: {}, spots: {}, play: play(3, 120, [
      { ms: 120, cause: 'world, weather and effects (90 ms)', s: 0.4 },
      { ms: 45, cause: 'memory clean-up', s: 3.25 },
      { ms: 40, cause: 'drawing (30 ms)', s: 42 },
    ]) }]);
    const t = report(m);
    expect(t).toContain('In the first 10 s, every run: 120.0 ms at 0.4 s, world, weather and effects (90 ms); 45.0 ms at 3.3 s, memory clean-up.');
    expect(t).not.toContain('at 42.0 s');
  });

  it('reports the mirrors a frame while driving the lane, and refuses a drive against a sit (#1811)', () => {
    const drive = { vehicle: 'vauclair', mirrors: 3, speed: 13, metres: 780, pictures: 270 };
    const driven = (ms) => ({ seconds: 30, frames: 1000, longFrames: 0, longestMs: 20, causes: [], mirrorsMs: ms, mirrorsMaxMs: 5, drive });
    const before = combineRuns([{ load: {}, spots: {}, play: driven(3.45) }]);
    const after = combineRuns([{ load: {}, spots: {}, play: driven(0.4) }, { load: {}, spots: {}, play: driven(0.5) }, { load: {}, spots: {}, play: driven(0.47) }]);
    expect(after.play.mirrorsMs).toBe(0.47);
    const t = report(after, before);
    expect(t).toContain('Play, 30 s driving the lane in the vauclair (3 mirrors) at 13 m/s');
    expect(t).toMatch(/updateMirrors: .*0\.47.* ms a frame on average, 5\.0 ms at most in a frame, 3\.0 pictures a second in each mirror\./);
    const sat = { spots: {}, play: { seconds: 30, frames: 1000, longFrames: 0, longestMs: 20, causes: [] } };
    expect(incomparable(sat, after)).toContain('driving the lane (--drive)');
    expect(incomparable(after, before)).toBe('');
  });
});

describe('the stages the features run in (#1892)', () => {
  const run = (farm, girls) => ({ spots: { yard: { ms: 10, stages: [['farm features', farm], ['girls', girls]] } } });

  it('keeps each stage the median of the runs, and --compare shows "farm features" and "girls" before and after', () => {
    const before = combineRuns([run(2.0, 1.0), run(2.2, 1.1), run(2.1, 0.9)]);
    expect(before.spots.yard.stages).toEqual([['farm features', 2.1], ['girls', 1.0]]);
    const after = combineRuns([run(1.2, 0.5), run(1.3, 0.6), run(1.1, 0.5)]);
    const text = report(after, before);
    expect(text).toContain('"farm features" ms a frame: yard 2.10 → 1.20 (-0.90, -43%)');
    expect(text).toContain('"girls" ms a frame: yard 1.00 → 0.50 (-0.50, -50%)');
  });
});

describe('memory (#1894)', () => {
  // One point's graphics as tools/gpuMemory.mjs gives it: `mb` in all, the textures making up the rest.
  const graphics = (mb, extra = {}) => ({
    mb, geometries: { count: 10, mb: 100 }, textures: { count: 20, mb: mb - 100 }, shadows: { count: 1, mb: 0 }, mirrors: { count: 0, mb: 0 },
    targets: { count: 0, mb: 0 }, screen: { count: 1, mb: 0 }, three: { geometries: 12, textures: 22 },
    biggestTextures: [{ name: 'grass', width: 2048, height: 2048, mb: 22.4 }], biggestGeometries: [{ name: 'terrain', mb: 9.5 }], notOnCard: { count: 3, mb: 12 }, ...extra,
  });
  const point = (heapMb, mb) => ({ heapMb, graphics: graphics(mb) });
  const run = (heap, gpu, { play = 0, grow = 0, spot = heap } = {}) => ({
    load: {}, spots: { yard: { calls: 900, triangles: 1e6, heapMb: spot } },
    memory: { ready: point(heap, gpu), spots: point(heap, gpu), ...(play ? { seconds: play, start: point(heap, gpu), end: point(heap + grow, gpu + grow) } : {}) },
  });

  it('keeps the median of the heap and the graphics at each point, and the growth a minute', () => {
    const m = combineRuns([run(300, 400, { play: 30, grow: 1 }), run(310, 420, { play: 30, grow: 2 }), run(320, 410, { play: 30, grow: 4 })]);
    expect(m.memory.ready.heapMb).toBe(310);
    expect(m.memory.spots.graphicsMb).toBe(410);
    expect(m.spots.yard.heapMb).toBe(310);
    expect(m.memory.growth).toEqual({ seconds: 30, heapMb: 2, graphicsMb: 4, heapMbMin: 4, graphicsMbMin: 8 }); // the end's median less the start's
    const text = report(m);
    expect(text).toContain('Heap after a collection: 310 MB after Ready, 310 MB after the spots; 312 MB at most, after the play.');
    expect(text).toContain('Graphics card: 410 MB at Ready, 410 MB after the spots (geometries 100, textures 310; 10 geometries and 20 textures counted, three.js has 12 geometries and 22 textures on the card). Not yet on the card: 12 MB of textures in the scene.');
    expect(text).toContain('Growth over 30 s of play: heap 310 → 312 MB, +4.0 MB a minute; graphics 410 → 414 MB, +8.0 MB a minute.');
    expect(text).toContain('Over budget: graphics grew 8.0 MB a minute in play > 5.'); // the heap's 4 a minute is inside its limit
    expect(text).toContain('| Frames over 33 ms | Heap MB |');
    expect(text).toContain('| yard | 900 | 1.00M |  |  |  |  | 310 |'); // the heap at each spot
  });

  it('says "Over budget" for the heap, the graphics card and growth past their budgets', () => {
    const heap = overBudget(combineRuns([run(LOCAL_BUDGETS.heapMb - 50, 500, { spot: LOCAL_BUDGETS.heapMb + 20 })]));
    expect(heap).toEqual([`heap: ${LOCAL_BUDGETS.heapMb + 20} MB at yard > ${LOCAL_BUDGETS.heapMb}`]);
    const gpu = overBudget(combineRuns([run(300, LOCAL_BUDGETS.graphicsMb + 100)]));
    expect(gpu).toEqual([`graphics card: 1,100 MB at Ready > 1,000`]);
    const growth = overBudget(combineRuns([run(300, 400, { play: 60, grow: LOCAL_BUDGETS.growthMbMin + 1 })]));
    expect(growth).toEqual([`heap grew 6.0 MB a minute in play > ${LOCAL_BUDGETS.growthMbMin}`, `graphics grew 6.0 MB a minute in play > ${LOCAL_BUDGETS.growthMbMin}`]);
    expect(report(combineRuns([run(300, LOCAL_BUDGETS.graphicsMb + 100)]))).toContain('Over budget: graphics card: 1,100 MB at Ready > 1,000.');
    expect(overBudget(combineRuns([run(LOCAL_BUDGETS.heapMb, LOCAL_BUDGETS.graphicsMb, { play: 60, grow: 0 })]))).toEqual([]); // at a budget is not over it
  });

  it('shows memory before and after, and counts it in the verdict', () => {
    const before = combineRuns([run(400, 600)]);
    const after = combineRuns([run(300, 500)]);
    const text = report(after, before);
    expect(text).toContain('Heap after a collection: 400 → 300 (-100, -25%) MB after Ready');
    expect(text).toContain('Graphics card: 600 → 500 (-100, -17%) MB at Ready');
    expect(verdict(after, before)).toBe('better');
    expect(report(after, { load: {}, spots: {} })).toContain('Heap after a collection: 300 MB after Ready'); // a before from before #1894
    expect(text).toContain('| 400 → 300 (-100, -25%) |'); // the spot's heap column, before and after
    const leak = combineRuns([run(300, 500, { play: 60, grow: 20 })]);
    const mended = combineRuns([run(300, 500, { play: 60, grow: 1 })]);
    expect(verdict(mended, leak)).toBe('better'); // a leak stopped reads as better
    expect(report({ load: {}, spots: { yard: spot(900, 6) } })).not.toContain('Heap MB'); // no column for a result without it
  });

  // A play as perf.mjs measures it since #2067: the first minute's ramp apart, read a minute after the click when the play is long enough to
  // reach a minute past it. `ramp` MB in the first minute, then `rate` MB a minute, each for both the heap and the graphics.
  const played = (heap, gpu, { seconds, ramp = 0, rate = 0 }) => {
    const past = seconds >= RATE_MIN_PLAY_S;
    const end = past ? ramp + (rate * (seconds - MEMORY_RAMP_S)) / 60 : ramp;
    return {
      load: {}, spots: { yard: { calls: 900, triangles: 1e6, heapMb: heap } },
      memory: {
        ready: point(heap, gpu), spots: point(heap, gpu), seconds, rampS: MEMORY_RAMP_S, start: point(heap, gpu),
        ...(past ? { minute: point(heap + ramp, gpu + ramp) } : {}), end: point(heap + end, gpu + end),
      },
    };
  };

  it('measures the growth past the first minute, with the ramp at the start of play on a line of its own (#2067)', () => {
    // Steep in the first minute (the ground painted out and the code compiled, #2025), then flat: under budget for the rate.
    const flat = combineRuns([played(350, 710, { seconds: 180, ramp: 12, rate: 0.5 })]);
    expect(flat.memory.ramp).toEqual({ seconds: 60, heapMb: 12, graphicsMb: 12 });
    expect(flat.memory.growth).toEqual({ from: 60, seconds: 120, heapMb: 1, graphicsMb: 1, heapMbMin: 0.5, graphicsMbMin: 0.5 });
    expect(overBudget(flat)).toEqual([]);
    const text = report(flat);
    expect(text).toContain('Ramp in the first 60 s of play: heap 350 → 362 MB, +12.0 MB; graphics 710 → 722 MB, +12.0 MB.');
    expect(text).toContain('Growth past the first 60 s, over the next 120 s: heap 362 → 363 MB, +0.5 MB a minute; graphics 722 → 723 MB, +0.5 MB a minute.');
    expect(text).not.toContain('Over budget');
    // One that keeps rising after the first minute still reads over.
    const leak = combineRuns([played(350, 710, { seconds: 180, ramp: 12, rate: LOCAL_BUDGETS.growthMbMin + 1 })]);
    expect(overBudget(leak)).toEqual([
      `heap grew 6.0 MB a minute in play past the first 60 s > ${LOCAL_BUDGETS.growthMbMin}`,
      `graphics grew 6.0 MB a minute in play past the first 60 s > ${LOCAL_BUDGETS.growthMbMin}`,
    ]);
    expect(report(leak)).toContain('Over budget: heap grew 6.0 MB a minute in play past the first 60 s > 5; graphics grew 6.0 MB a minute in play past the first 60 s > 5.');
    expect(verdict(flat, leak)).toBe('better'); // a leak stopped reads as better
    expect(report(flat, leak)).toContain('heap 362 → 363 MB, 6.0 → 0.5 (-5.5, -92%) MB a minute');
  });

  it('gives a play too short to reach a minute past the ramp its ramp alone, and says the rate was not measured (#2067)', () => {
    const short = combineRuns([played(350, 710, { seconds: 60, ramp: 59 })]);
    expect(short.memory.ramp).toEqual({ seconds: 60, heapMb: 59, graphicsMb: 59 });
    expect(short.memory.growth).toBeUndefined();
    expect(overBudget(short)).toEqual([]); // a ramp is held to nothing
    const text = report(short);
    expect(text).toContain('Ramp in the first 60 s of play: heap 350 → 409 MB, +59.0 MB; graphics 710 → 769 MB, +59.0 MB.');
    expect(text).toContain(`Growth a minute past the ramp: not measured, as 60 s of play doesn't reach a minute past the first 60 s (give --play ${RATE_MIN_PLAY_S} or more).`);
  });

  it('compares with an older result that gave no ramp, saying so, and leaves its rate out of the verdict (#2067)', () => {
    const old = combineRuns([run(350, 710, { play: 60, grow: 59 })]); // measured from the click, as before #2067
    const now = combineRuns([played(350, 710, { seconds: 180, ramp: 59, rate: 0.5 })]);
    const text = report(now, old);
    expect(text).toContain('Ramp in the first 60 s of play: heap 350 → 409 MB, +59.0 MB; graphics 710 → 769 MB, +59.0 MB.');
    expect(text).toContain('Growth past the first 60 s, over the next 120 s: heap 409 → 410 MB, +0.5 MB a minute; graphics 769 → 770 MB, +0.5 MB a minute.');
    expect(text).toContain('The before is from before the ramp was given apart (#2067): its growth, +59.0 MB a minute for the heap and +59.0 for the graphics, was measured from the click, so it is not set against the rate past the ramp.');
    expect(verdict(now, old)).toBe('same');
    expect(report(old)).toContain('Measured from the click, with the ramp at the start of play in it: a result from before #2067.');
    // The other way round: the older result as the after.
    const back = report(old, now);
    expect(back).toContain('Growth over 60 s of play: heap 350 → 409 MB, +59.0 MB a minute; graphics 710 → 769 MB, +59.0 MB a minute.');
    expect(back).toContain('The before gave the ramp apart (#2067), and grew +0.5 MB a minute for the heap and +0.5 for the graphics past it, so its growth is not set against this one from the click.');
    expect(verdict(old, now)).toBe('same');
  });

  it('sets a ramp only against one over as many seconds (#2067)', () => {
    const ninety = combineRuns([played(350, 710, { seconds: 90, ramp: 30 })]); // the whole 90 s its ramp
    const long = combineRuns([played(350, 710, { seconds: 180, ramp: 12 })]);
    const text = report(ninety, long);
    expect(text).toContain('Ramp in the first 90 s of play: heap 350 → 380 MB, +30.0 MB; graphics 710 → 740 MB, +30.0 MB.');
    expect(text).toContain("The before's ramp was over its first 60 s, so it is not set against this one over 90.");
    expect(report(long, combineRuns([played(350, 710, { seconds: 120, ramp: 20 })]))).toContain('Ramp in the first 60 s of play: heap 350 → 362 MB, 20.0 → 12.0 MB; graphics 710 → 722 MB, 20.0 → 12.0 (-8.0, -40%) MB.'); // the heap's 8 within its noise
  });

  it('lists the biggest textures and geometries by name', () => {
    const lists = memoryLists(combineRuns([run(300, 400)]).memory);
    expect(lists).toContain('    22.4 MB  grass  2048×2048');
    expect(lists).toContain('     9.5 MB  terrain');
  });
});
