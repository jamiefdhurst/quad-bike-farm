// The pure part of tools/perf.mjs: combining runs and the before-and-after table /perf puts in a PR. Tested in tests/perfReport.test.js.
// Run on its own, it reads a frame report pasted from another machine (`?report` in the game's address, #1780) and prints it as that table:
//
//   node tools/perfReport.mjs <file>      the report in the file (the lines round it are ignored), held to the laptop's frame in LOCAL_BUDGETS
//
// Draw calls and triangles are the same on every run (tools/frameBudget.mjs); ms a frame and the load time are not, so several runs are taken
// and the median kept, and a change smaller than NOISE is called "same" rather than a win.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGETS } from './frameBudget.mjs';
import { parseReport } from '../src/debug/frameReport.ts';

/**
 * Budgets that only mean something on a real GPU, checked locally and never in CI.
 *
 * The frame's numbers are a target, not a description of today (#1779): an ordinary laptop at 30 frames a second at full detail, so 33 ms a
 * frame with the CPU slowed twice at a laptop's screen (`--laptop`), no frame over 100 ms there, and 14 ms on Jamie's Mac unslowed. Every
 * spot over is reported as over, however many are, and a number here is changed only on Jamie's word, never to fit what was measured (the
 * old 18 followed the game up from 8, docs/decisions/performance.md, "The rethink"). Provisional until a real laptop is measured.
 */
export const LOCAL_BUDGETS = {
  ms: 14, // the game's own work a frame at any spot (the simulation and handing the frame over), on Jamie's Mac unslowed: the laptop's 33 ms over the 2.3 times `--laptop` slows a frame (#1779; it was 18, then what the slowest spots held)
  laptopMs: 33, // the same, measured with `--laptop`: 30 frames a second on an ordinary laptop (#1779)
  laptopWorstMs: 100, // the longest frame at any spot measured with `--laptop` (#1779)
  readyS: 2.5, // seconds from opening the page to "Ready" (.claude/rules/checking.md)
  allocKb: 1000, // KB the game allocates a frame, sat at the spawn or riding a quad flat out (`--alloc`): October's level (#174, #1785)
  // Memory (#1894), set from the laptop the game is aimed at, which shares 8 GB between the game, the browser and its graphics, not from what
  // is measured today, and changed only on Jamie's word (14 December 2026):
  heapMb: 700, // the JavaScript heap after a forced collection, at Ready, at any spot or after a minute's play
  graphicsMb: 1000, // what the graphics card holds (tools/gpuMemory.mjs), at Ready, after the spots or after a minute's play
  growthMbMin: 5, // how much either grows a minute in `--play` past its first minute's ramp (#2067), after a collection: more is something kept that should be let go
};

/** The ramp at the start of play (#2025, #2067): the ground painted out to `paintNear` and V8 compiling the game's code, both done within about
 * a minute of the click. `--play` reads the memory this long after the click, gives what grew before it on a line of its own and holds only what
 * grew after it to `growthMbMin`; a play shorter than `RATE_MIN_PLAY_S` doesn't reach a minute past it, so gives the ramp alone. */
export const MEMORY_RAMP_S = 60;
export const RATE_MIN_PLAY_S = 2 * MEMORY_RAMP_S;

/** How far a measured number has to move to count as a change, not run-to-run noise. Two builds of the same game on Jamie's Mac differed by up
 * to 1 ms a frame at a spot and 3 ms in the worst frame; calls and triangles drift a little with main between a before and an after. */
export const NOISE = { playLong: 2, calls: 25, triangles: 20000, ms: 1.2, worstMs: 4, p99Ms: 4, longFrames: 1, mirrorsMs: 0.05, readyS: 0.2, mb: 0.5, allocKb: 150, allocMbS: 10, stageMs: 0.15, heapMb: 10, graphicsMb: 5, growthMbMin: 2 };

/** What `--laptop` measures with (#1779): Chrome's CPU slowed twice, which slows the game's frame about 2.3 times, for a mid-range laptop
 * processor's one thread against an M4 Max's (1.9 to 2.4 times in Geekbench 6 single-core; docs/decisions/performance.md), and
 * a laptop's 1920 by 1080 screen at one pixel a point. The GPU is not slowed: what integrated graphics does with the scene waits for a real one. */
export const LAPTOP = { throttle: 2, screen: { width: 1920, height: 1080, deviceScaleFactor: 1 } };
/** The page's size unless `--laptop` says otherwise, and what a result from before #1779, which doesn't say, was measured at. */
export const MAC_SCREEN = { width: 1600, height: 1000, deviceScaleFactor: 2 };

/** What a result was measured with, as words: an old result with nothing recorded was the Mac's screen unslowed. */
export function measuredWith(m) {
  const t = m.throttle ?? 1;
  const s = m.screen ?? MAC_SCREEN;
  return `${t === 1 ? 'the CPU unslowed' : `the CPU slowed ${t} times`} at ${s.width} by ${s.height}, ${s.deviceScaleFactor}x`;
}

/** Why two results can't be compared (measured with different slowing or screens), or '' when they can (#1779). */
export function incomparable(before, after) {
  const a = measuredWith(before);
  const b = measuredWith(after);
  if (a !== b) return `the before was measured with ${a} and the after with ${b}; measure both the same way`;
  // `--short` (#1899) slows the CPU only at the spots, so its frames aren't a `--laptop` run's, which slows the load and the click too.
  if (!!before.short !== !!after.short) return `one was measured with --short (the CPU slowed only at the spots) and the other without; measure both the same way`;
  if (!!before.play?.drive !== !!after.play?.drive) return `one minute of play was spent driving the lane (--drive) and the other sat at the spawn; measure both the same way`;
  return '';
}

/** Where `--alloc` samples the heap (#1785): sat in the car at the spawn as the game opens, and on a quad ridden flat out. */
export const ALLOC_PLACES = { spawn: 10, ride: 20 }; // seconds each

/** The key a profile's call frame is listed under: the function, its file and its line (a dependency's from the checkout's .vite, #2097). */
const frameKey = (f) => `${f.functionName || '(anon)'} ${f.url.replace(/.*\/(src|node_modules|\.vite|assets)\//, '$1/').replace(/\?.*/, '')}:${f.lineNumber + 1}`;

/**
 * Chrome's sampling heap profile (`HeapProfiler.stopSampling`) as totals and two lists: MB a second and KB a frame, the `top` functions that
 * allocate most themselves, and the `top` of the game's own functions (`own(url)`) with most allocated under them, each counted once a sample.
 */
export function allocSummary(profile, { seconds, frames, own, top = 15 }) {
  const self = new Map();
  const under = new Map();
  let total = 0;
  const walk = (node, stack) => {
    const k = frameKey(node.callFrame);
    const isOwn = own(node.callFrame.url);
    const here = isOwn && !stack.includes(k) ? [...stack, k] : stack;
    if (node.selfSize) {
      total += node.selfSize;
      self.set(k, (self.get(k) ?? 0) + node.selfSize);
      for (const o of here) under.set(o, (under.get(o) ?? 0) + node.selfSize);
    }
    for (const c of node.children ?? []) walk(c, here);
  };
  walk(profile.head, []);
  const list = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top).map(([name, bytes]) => ({ name, kbFrame: bytes / 1024 / Math.max(1, frames) }));
  return { mbS: total / 1e6 / seconds, kbFrame: total / 1024 / Math.max(1, frames), self: list(self), under: list(under) };
}

/** The two lists of one place's sample, for the terminal. */
export function allocLists(place, a) {
  const rows = (xs) => xs.map((x) => `${x.kbFrame.toFixed(1).padStart(8)} KB/f  ${x.name}`).join('\n');
  return `ALLOCATED ${place}: ${a.mbS.toFixed(1)} MB a second, ${n0(a.kbFrame)} KB a frame (the median of the runs; the lists are the first run's)\nSELF\n${rows(a.self)}\n\nUNDER THE GAME'S OWN\n${rows(a.under)}\n`;
}

/**
 * Several runs' memory (#1894) into one: at each point measured (`ready`, after the `spots`, and with `--play` its `start`, `minute` and `end`) the heap
 * and the graphics total the median of the runs, with the graphics' parts and the counts from the run nearest that median; the ramp at the start
 * of play and the growth past it (#2067), each a later point's median less an earlier one's; the biggest textures and geometries from the first
 * run's last point.
 */
export function combineMemory(mems) {
  if (!mems.length) return undefined;
  const out = {};
  for (const at of ['ready', 'spots', 'start', 'minute', 'end']) {
    const all = mems.map((m) => m[at]).filter(Boolean);
    if (!all.length) continue;
    const graphicsMb = median(all.map((p) => p.graphics?.mb));
    // The parts from the run nearest the median, so they add up to the total given.
    const first = [...all].sort((a, b) => Math.abs((a.graphics?.mb ?? 0) - graphicsMb) - Math.abs((b.graphics?.mb ?? 0) - graphicsMb))[0].graphics;
    out[at] = {
      heapMb: median(all.map((p) => p.heapMb)),
      graphicsMb,
      ...(first ? { parts: Object.fromEntries(['geometries', 'textures', 'shadows', 'mirrors', 'targets', 'screen'].map((k) => [k, first[k]?.mb ?? 0])), notOnCardMb: first.notOnCard?.mb, counted: { geometries: first.geometries?.count, textures: first.textures?.count }, three: first.three } : {}),
    };
  }
  const played = mems.filter((m) => m.start && m.end && m.seconds);
  // Each a later point's median less an earlier one's, so the growth is what the line's two numbers show.
  const grew = (from, to) => ({ heapMb: out[to].heapMb - out[from].heapMb, graphicsMb: out[to].graphicsMb - out[from].graphicsMb });
  const rate = (g, seconds) => ({ heapMbMin: (g.heapMb * 60) / seconds, graphicsMbMin: (g.graphicsMb * 60) / seconds });
  const rampS = played[0]?.rampS;
  if (played.length && rampS === undefined) {
    // A result from before #2067: the growth from the click, the ramp in it, as it was measured.
    const seconds = played[0].seconds;
    const g = grew('start', 'end');
    out.growth = { seconds, ...g, ...rate(g, seconds) };
  } else if (played.length) {
    const seconds = played[0].seconds;
    if (played.every((m) => m.minute)) {
      out.ramp = { seconds: rampS, ...grew('start', 'minute') };
      const g = grew('minute', 'end');
      out.growth = { from: rampS, seconds: seconds - rampS, ...g, ...rate(g, seconds - rampS) };
    } else out.ramp = { seconds, ...grew('start', 'end') }; // too short to reach a minute past the ramp: the ramp alone, no rate
  }
  const last = mems[0].end ?? mems[0].spots ?? mems[0].ready;
  out.biggestTextures = last?.graphics?.biggestTextures ?? [];
  out.biggestGeometries = last?.graphics?.biggestGeometries ?? [];
  return out;
}

/** The most the heap and the graphics held at any point measured, and where: { heap: [mb, where], graphics: [mb, where] }. */
export function memoryPeaks(m, spots = {}) {
  const heap = [[m?.ready?.heapMb, 'at Ready'], [m?.spots?.heapMb, 'after the spots'], [m?.end?.heapMb, 'after the play']];
  for (const [spot, s] of Object.entries(spots)) heap.push([s.heapMb, `at ${spot}`]);
  const graphics = [[m?.ready?.graphicsMb, 'at Ready'], [m?.spots?.graphicsMb, 'after the spots'], [m?.end?.graphicsMb, 'after the play']];
  const most = (xs) => xs.filter(([v]) => Number.isFinite(v)).sort((a, b) => b[0] - a[0])[0];
  return { heap: most(heap), graphics: most(graphics) };
}

/** The memory's lines for the report, before and after when there is a before. */
export function memoryReport(after, before) {
  const m = after.memory;
  if (!m) return [];
  const b = before?.memory;
  const mb = (v) => n0(v);
  const lines = [];
  const peak = memoryPeaks(m, after.spots);
  const peakBefore = b ? memoryPeaks(b, before.spots) : {};
  const at = (p, pb, noise) => (p ? `${cell(p[0], pb?.[0], noise, mb)} MB at most, ${p[1]}` : '');
  const heapAt = [['Ready', 'ready'], ['the spots', 'spots']].filter(([, k]) => m[k]?.heapMb !== undefined).map(([w, k]) => `${cell(m[k].heapMb, b?.[k]?.heapMb, NOISE.heapMb, mb)} MB after ${w}`);
  if (peak.heap) lines.push(`Heap after a collection: ${heapAt.join(', ')}; ${at(peak.heap, peakBefore.heap, NOISE.heapMb)}.`);
  const g = m.spots ?? m.ready;
  if (g?.graphicsMb !== undefined) {
    const gb = b?.spots ?? b?.ready;
    const parts = Object.entries(g.parts ?? {}).filter(([, v]) => v > 0).map(([k, v]) => `${k === 'targets' ? 'other targets' : k} ${cell(v, gb?.parts?.[k], NOISE.graphicsMb, mb)}`).join(', ');
    // What the walk reached beside what three.js has on the card: the gap is what the game keeps out of the scene (a pool's spares).
    const ours = g.counted?.geometries !== undefined ? `; ${n0(g.counted.geometries)} geometries and ${n0(g.counted.textures)} textures counted` : '';
    const three = g.three?.geometries !== undefined ? `${ours || ';'}${ours ? ',' : ''} three.js has ${n0(g.three.geometries)} geometries and ${n0(g.three.textures)} textures on the card` : ours;
    const ready = m.ready?.graphicsMb !== undefined && m.spots ? `${cell(m.ready.graphicsMb, b?.ready?.graphicsMb, NOISE.graphicsMb, mb)} MB at Ready, ` : '';
    // Textures in the scene that three.js hasn't sent to the card yet (it sends one at its first draw), not in the total.
    const waiting = g.notOnCardMb > 0 ? ` Not yet on the card: ${mb(g.notOnCardMb)} MB of textures in the scene.` : '';
    lines.push(`Graphics card: ${ready}${cell(g.graphicsMb, gb?.graphicsMb, NOISE.graphicsMb, mb)} MB ${m.spots ? 'after the spots' : 'at Ready'} (${parts}${three}).${waiting}`);
  }
  const signed = (v) => `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(1)}`;
  if (m.growth && !m.ramp) {
    // A result from before #2067, its growth measured from the click with the ramp in it.
    const gr = m.growth;
    const bg = b?.ramp ? undefined : b?.growth;
    lines.push(`Growth over ${gr.seconds} s of play: heap ${mb(m.start.heapMb)} → ${mb(m.end.heapMb)} MB, ${cell(gr.heapMbMin, bg?.heapMbMin, NOISE.growthMbMin, signed)} MB a minute; graphics ${mb(m.start.graphicsMb)} → ${mb(m.end.graphicsMb)} MB, ${cell(gr.graphicsMbMin, bg?.graphicsMbMin, NOISE.growthMbMin, signed)} MB a minute. Measured from the click, with the ramp at the start of play in it: a result from before #2067.`);
    if (b?.ramp) lines.push(`The before gave the ramp apart (#2067)${b.growth ? `, and grew ${signed(b.growth.heapMbMin)} MB a minute for the heap and ${signed(b.growth.graphicsMbMin)} for the graphics past it` : ''}, so its growth is not set against this one from the click.`);
  }
  if (m.ramp) {
    // The ramp at the start of play (#2025, #2067), held to nothing, so it is seen but doesn't hide a leak in the rate.
    const r = m.ramp;
    // Only a ramp over as many seconds is set against it: a play of 90 s gives its whole 90 as the ramp.
    const rb = b?.ramp?.seconds === r.seconds ? b.ramp : undefined;
    const at = m.minute ? 'minute' : 'end';
    // Signed alone; before and after, plain, as the change in brackets carries the sign.
    const fmtFor = (before) => (before ? (v) => v.toFixed(1) : signed);
    const rf = fmtFor(rb);
    lines.push(`Ramp in the first ${r.seconds} s of play: heap ${mb(m.start.heapMb)} → ${mb(m[at].heapMb)} MB, ${cell(r.heapMb, rb?.heapMb, NOISE.heapMb, rf)} MB; graphics ${mb(m.start.graphicsMb)} → ${mb(m[at].graphicsMb)} MB, ${cell(r.graphicsMb, rb?.graphicsMb, NOISE.graphicsMb, rf)} MB.`);
    const gr = m.growth;
    const bg = b?.ramp ? b.growth : undefined; // only a rate measured past the ramp too is set against it
    const fmt = fmtFor(bg);
    if (gr) lines.push(`Growth past the first ${gr.from} s, over the next ${gr.seconds} s: heap ${mb(m.minute.heapMb)} → ${mb(m.end.heapMb)} MB, ${cell(gr.heapMbMin, bg?.heapMbMin, NOISE.growthMbMin, fmt)} MB a minute; graphics ${mb(m.minute.graphicsMb)} → ${mb(m.end.graphicsMb)} MB, ${cell(gr.graphicsMbMin, bg?.graphicsMbMin, NOISE.growthMbMin, fmt)} MB a minute.`);
    else lines.push(`Growth a minute past the ramp: not measured, as ${r.seconds} s of play doesn't reach a minute past the first ${MEMORY_RAMP_S} s (give --play ${RATE_MIN_PLAY_S} or more).`);
    if (b?.ramp && !rb) lines.push(`The before's ramp was over its first ${b.ramp.seconds} s, so it is not set against this one over ${r.seconds}.`);
    if (b?.growth && !b.ramp) lines.push(`The before is from before the ramp was given apart (#2067): its growth, ${signed(b.growth.heapMbMin)} MB a minute for the heap and ${signed(b.growth.graphicsMbMin)} for the graphics, was measured from the click, so it is not set against the rate past the ramp.`);
  }
  return lines;
}

/** The twenty biggest textures and geometries, for the terminal, so the first thing to cut is plain. */
export function memoryLists(m) {
  if (!m?.biggestTextures?.length && !m?.biggestGeometries?.length) return '';
  const size = (t) => (t.width ? `  ${t.width}×${t.height}` : '');
  const rows = (xs) => xs.map((x) => `${x.mb.toFixed(1).padStart(8)} MB  ${x.name}${size(x)}`).join('\n');
  return `BIGGEST TEXTURES AND TARGETS (the first run's)\n${rows(m.biggestTextures)}\n\nBIGGEST GEOMETRIES\n${rows(m.biggestGeometries)}\n`;
}

const median = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return undefined;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** Several runs of { load, spots } into one: each number the median of the runs, the slowest features from the run nearest that median. */
export function combineRuns(runs) {
  const load = {};
  for (const k of ['readyS', 'shadersS', 'mb', 'heapMb']) load[k] = median(runs.map((r) => r.load?.[k]));
  // What the game said each run's shader step went on (`g.shaderPrep`, #2034), every run's, as a split is only read beside its own total.
  const preps = runs.map((r) => r.load?.shaderPrep).filter(Boolean);
  if (preps.length) load.shaderPreps = preps;
  const memory = combineMemory(runs.map((r) => r.memory).filter(Boolean));
  // The allocation samples (`--alloc`): each total the median of the runs, the lists from the first run.
  let alloc;
  for (const place of new Set(runs.flatMap((r) => Object.keys(r.alloc ?? {})))) {
    const all = runs.map((r) => r.alloc?.[place]).filter(Boolean);
    alloc ??= {};
    alloc[place] = { mbS: median(all.map((a) => a.mbS)), kbFrame: median(all.map((a) => a.kbFrame)), self: all[0].self, under: all[0].under };
  }
  const spots = {};
  for (const spot of new Set(runs.flatMap((r) => Object.keys(r.spots ?? {})))) {
    const all = runs.map((r) => r.spots?.[spot]).filter(Boolean);
    const s = {};
    for (const k of ['calls', 'triangles', 'ms', 'worstMs', 'p99Ms', 'longFrames', 'heapMb']) s[k] = median(all.map((x) => x[k]));
    if (s.heapMb === undefined) delete s.heapMb; // a result from before #1894, or a run that didn't ask
    const near = [...all].sort((a, b) => Math.abs((a.ms ?? 0) - (s.ms ?? 0)) - Math.abs((b.ms ?? 0) - (s.ms ?? 0)))[0];
    if (near?.slowest) s.slowest = near.slowest;
    // Where each frame's JS time goes (`--stages`): each stage the median of the runs, so --compare can hold a stage to a kill line (#1892).
    const names = [...new Set(all.flatMap((x) => (x.stages ?? []).map(([n]) => n)))];
    if (names.length) s.stages = names.map((n) => [n, median(all.map((x) => x.stages?.find(([m]) => m === n)?.[1]).filter((v) => v !== undefined))]);
    const causes = all.flatMap((x) => x.causes ?? []);
    if (causes.length) s.causes = causes.slice(-3);
    spots[spot] = s;
  }
  // A minute of play at the spawn (`--play`, #1799): the median count of long frames and of each run's longest, causes from every run.
  const plays = runs.map((r) => r.play).filter(Boolean);
  const play = plays.length ? combinePlays(plays) : undefined;
  return { load, spots, ...(alloc ? { alloc } : {}), ...(play ? { play } : {}), ...(memory ? { memory } : {}) };
}

/** Several runs' minutes of play into one: frames and long frames the median, the longest the median of each run's longest, every long frame's
 * cause kept, tallied by `playCauses`. */
export function combinePlays(plays) {
  return {
    seconds: plays[0].seconds,
    runs: plays.length,
    frames: median(plays.map((p) => p.frames)),
    longFrames: median(plays.map((p) => p.longFrames)),
    longestMs: median(plays.map((p) => p.longestMs)),
    maxMs: Math.max(...plays.map((p) => p.longestMs)), // the longest frame of any run, which one bad run's median hides
    causes: plays.flatMap((p) => p.causes ?? []),
    ...(plays[0].mirrorsMs === undefined ? {} : { mirrorsMs: median(plays.map((p) => p.mirrorsMs)), mirrorsMaxMs: Math.max(...plays.map((p) => p.mirrorsMaxMs ?? 0)) }),
    ...(plays[0].drive ? { drive: plays[0].drive } : {}),
  };
}

/** The seconds after the click that `--play` lists frame by frame (#1429's first seconds of play). */
export const FIRST_SECONDS = 10;

/** The long frames' causes as the game names them, grouped with the ms it puts in brackets taken off: [{ cause, count, longestMs }], most first. */
export function playCauses(causes) {
  const by = new Map();
  for (const { ms, cause } of causes) {
    const k = cause.replace(/\s*\(\d+ ms\)$/, '');
    const c = by.get(k) ?? { cause: k, count: 0, longestMs: 0 };
    c.count++;
    c.longestMs = Math.max(c.longestMs, ms);
    by.set(k, c);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || b.longestMs - a.longestMs);
}

/** The minute of play's lines for the report, before and after when there is a before. */
export function playReport(after, before) {
  if (!after) return [];
  const runs = after.runs > 1 ? `, the median of ${after.runs} runs` : '';
  // With several runs the longest is the median of each run's longest, as a spot's worst frame is, and the longest of any run is given beside it.
  const most = after.runs > 1 && after.maxMs !== undefined ? `, ${ms1(after.maxMs)} at most in any run` : '';
  const where = after.drive && !after.drive.error ? `driving the lane in the ${after.drive.vehicle} (${after.drive.mirrors} mirrors) at ${after.drive.speed} m/s` : 'sat at the spawn';
  const lines = [
    `Play, ${after.seconds} s ${where}${runs}: ${cell(after.longFrames, before?.longFrames, NOISE.playLong, n0)} of ${n0(after.frames)} frames over 33 ms, the longest ${cell(after.longestMs, before?.longestMs, NOISE.worstMs, ms1)} ms${most}.`,
  ];
  if (after.drive?.error) lines.push(`The drive did not happen: ${after.drive.error}.`);
  // The mirrors' own time a frame (#1811), averaged over every frame played and the longest any frame gave them.
  const rate = after.drive?.pictures > 0 ? `, ${(after.drive.pictures / after.seconds / (after.drive.mirrors || 1)).toFixed(1)} pictures a second in each mirror` : '';
  if (after.mirrorsMs !== undefined) lines.push(`updateMirrors: ${cell(after.mirrorsMs, before?.mirrorsMs, NOISE.mirrorsMs, (v) => v.toFixed(2))} ms a frame on average, ${ms1(after.mirrorsMaxMs)} ms at most in a frame${rate}.`);
  const causes = playCauses(after.causes ?? []);
  if (causes.length) lines.push(`Their causes, every run: ${causes.map((c) => `${c.cause} ${c.count}×, the longest ${ms1(c.longestMs)} ms`).join('; ')}.`);
  // The first seconds after the click apart (#1429): a player feels them most, and a minute's count hides them.
  const first = (after.causes ?? []).filter((c) => c.s !== undefined && c.s < FIRST_SECONDS);
  if (first.length) lines.push(`In the first ${FIRST_SECONDS} s, every run: ${first.map((c) => `${ms1(c.ms)} ms at ${c.s.toFixed(1)} s, ${c.cause}`).join('; ')}.`);
  return lines;
}

/**
 * Each number over its budget, as lines: the frame budget's calls and triangles and the local ms and load time. The ms a frame is held to
 * the Mac's budget unslowed, to the laptop's (and its longest frame) for a run measured with `--laptop`, and to neither at any other slowing;
 * the frame budget's calls and triangles only at the screen CI counts them in.
 */
export function overBudget(m) {
  const over = [];
  const throttle = m.throttle ?? 1;
  const frameMs = m.laptop ? LOCAL_BUDGETS.laptopMs : throttle === 1 ? LOCAL_BUDGETS.ms : undefined;
  const who = m.laptop ? ' on the laptop' : '';
  // CI's calls and triangles are counted in its own window, 1000 points high (tools/frameBudget.mjs); a laptop's wider screen sees more.
  const sameWindow = (m.screen ?? MAC_SCREEN).height === MAC_SCREEN.height;
  for (const [spot, s] of Object.entries(m.spots)) {
    const b = sameWindow ? BUDGETS[spot] : undefined;
    if (b && s.calls > b.calls) over.push(`${spot}: ${Math.round(s.calls)} calls > ${b.calls}`);
    if (b && s.triangles > b.triangles) over.push(`${spot}: ${(s.triangles / 1e6).toFixed(2)}M triangles > ${(b.triangles / 1e6).toFixed(1)}M`);
    if (frameMs !== undefined && s.ms > frameMs) over.push(`${spot}: ${s.ms.toFixed(1)} ms a frame${who} > ${frameMs}`);
    if (m.laptop && s.worstMs > LOCAL_BUDGETS.laptopWorstMs) over.push(`${spot}: ${s.worstMs.toFixed(1)} ms worst frame on the laptop > ${LOCAL_BUDGETS.laptopWorstMs}`);
  }
  // The minute of play: no frame over 33 ms on the Mac unslowed, and none over the laptop's longest frame with `--laptop` (#1799).
  if (m.play && throttle === 1 && m.play.longFrames > 0) over.push(`play: ${n0(m.play.longFrames)} ${Math.round(m.play.longFrames) === 1 ? 'frame' : 'frames'} over 33 ms in ${m.play.seconds} s, the longest ${ms1(m.play.longestMs)} ms`);
  if (m.play && m.laptop && m.play.longestMs > LOCAL_BUDGETS.laptopWorstMs) over.push(`play: the longest frame ${ms1(m.play.longestMs)} ms on the laptop > ${LOCAL_BUDGETS.laptopWorstMs}`);
  if (m.load?.readyS > LOCAL_BUDGETS.readyS) over.push(`load: ${m.load.readyS.toFixed(2)} s to Ready > ${LOCAL_BUDGETS.readyS}`);
  for (const [place, a] of Object.entries(m.alloc ?? {})) {
    if (a.kbFrame > LOCAL_BUDGETS.allocKb) over.push(`allocated ${place}: ${n0(a.kbFrame)} KB a frame > ${n0(LOCAL_BUDGETS.allocKb)}`);
  }
  // Memory (#1894): the most the heap and the graphics card held anywhere measured, and how fast either grew in play.
  const peak = memoryPeaks(m.memory, m.spots);
  if (peak.heap?.[0] > LOCAL_BUDGETS.heapMb) over.push(`heap: ${n0(peak.heap[0])} MB ${peak.heap[1]} > ${LOCAL_BUDGETS.heapMb}`);
  if (peak.graphics?.[0] > LOCAL_BUDGETS.graphicsMb) over.push(`graphics card: ${n0(peak.graphics[0])} MB ${peak.graphics[1]} > ${n0(LOCAL_BUDGETS.graphicsMb)}`);
  // The growth past the first minute's ramp (#2067); a result from before it, from the click, as it was measured. The ramp is held to nothing.
  const gr = m.memory?.growth;
  const past = gr?.from !== undefined ? ` past the first ${gr.from} s` : '';
  if (gr?.heapMbMin > LOCAL_BUDGETS.growthMbMin) over.push(`heap grew ${gr.heapMbMin.toFixed(1)} MB a minute in play${past} > ${LOCAL_BUDGETS.growthMbMin}`);
  if (gr?.graphicsMbMin > LOCAL_BUDGETS.growthMbMin) over.push(`graphics grew ${gr.graphicsMbMin.toFixed(1)} MB a minute in play${past} > ${LOCAL_BUDGETS.growthMbMin}`);
  return over;
}

/** The change in one number: '' with nothing to compare, 'same' within the noise, else signed with the percentage. */
export function change(now, before, noise, fmt = (v) => String(Math.round(v))) {
  if (before === undefined || now === undefined) return '';
  const d = now - before;
  if (Math.abs(d) < noise) return 'same';
  const pct = before ? `, ${d > 0 ? '+' : ''}${Math.round((d / before) * 100)}%` : '';
  return `${d > 0 ? '+' : '-'}${fmt(Math.abs(d))}${pct}`;
}

/** Did anything move beyond the noise, and which way? 'better', 'worse', 'mixed' or 'same'. */
export function verdict(after, before) {
  let better = 0;
  let worse = 0;
  const cmp = (a, b, noise) => {
    if (a === undefined || b === undefined || Math.abs(a - b) < noise) return;
    if (a < b) better++;
    else worse++;
  };
  for (const [spot, s] of Object.entries(after.spots)) {
    const b = before.spots?.[spot];
    if (!b) continue;
    for (const k of ['calls', 'triangles', 'ms']) cmp(s[k], b[k], NOISE[k]);
  }
  cmp(after.load?.readyS, before.load?.readyS, NOISE.readyS);
  for (const [place, a] of Object.entries(after.alloc ?? {})) cmp(a.kbFrame, before.alloc?.[place]?.kbFrame, NOISE.allocKb);
  cmp(after.play?.longFrames, before.play?.longFrames, NOISE.playLong);
  const [pa, pb] = [memoryPeaks(after.memory, after.spots), memoryPeaks(before.memory, before.spots)];
  cmp(pa.heap?.[0], pb.heap?.[0], NOISE.heapMb);
  cmp(pa.graphics?.[0], pb.graphics?.[0], NOISE.graphicsMb);
  // A rate past the ramp is set only against another (#2067): one from the click, from before it, had the ramp in it.
  if (!after.memory?.ramp === !before.memory?.ramp) {
    cmp(after.memory?.growth?.heapMbMin, before.memory?.growth?.heapMbMin, NOISE.growthMbMin);
    cmp(after.memory?.growth?.graphicsMbMin, before.memory?.growth?.graphicsMbMin, NOISE.growthMbMin);
  }
  return better && worse ? 'mixed' : better ? 'better' : worse ? 'worse' : 'same';
}

const n0 = (v) => Math.round(v).toLocaleString('en-GB');
const tri = (v) => `${(v / 1e6).toFixed(2)}M`;
const ms1 = (v) => v.toFixed(1);
const s2 = (v) => v.toFixed(2);
const cell = (now, before, noise, fmt) => {
  if (now === undefined) return '';
  const c = change(now, before, noise, fmt);
  return before === undefined ? fmt(now) : `${fmt(before)} → ${fmt(now)}${c && c !== 'same' ? ` (${c})` : ''}`;
};

/** The markdown table for a PR body and the decisions file: each spot and the load, before and after (or just now, with no `before`). */
export function report(after, before) {
  // The heap after a collection at each spot (#1894), a column only when the result has it.
  const heap = Object.values(after.spots).some((s) => s.heapMb !== undefined);
  const lines = [`| Spot | Draw calls | Triangles | ms a frame | Worst frame ms | 1% low ms | Frames over 33 ms |${heap ? ' Heap MB |' : ''}`, `| --- | --- | --- | --- | --- | --- | --- |${heap ? ' --- |' : ''}`];
  for (const [spot, s] of Object.entries(after.spots)) {
    const b = before?.spots?.[spot] ?? {};
    lines.push(
      `| ${spot} | ${cell(s.calls, b.calls, NOISE.calls, n0)} | ${cell(s.triangles, b.triangles, NOISE.triangles, tri)} | ${cell(s.ms, b.ms, NOISE.ms, ms1)} | ${cell(s.worstMs, b.worstMs, NOISE.worstMs, ms1)} | ${cell(s.p99Ms, b.p99Ms, NOISE.p99Ms, ms1)} | ${cell(s.longFrames, b.longFrames, NOISE.longFrames, n0)} |${heap ? ` ${cell(s.heapMb, b.heapMb, NOISE.heapMb, n0)} |` : ''}`,
    );
  }
  const l = after.load ?? {};
  const lb = before?.load ?? {};
  // Which load of the farm each was (#1897): `--again` measures the second, in the same browser, with what is kept between loads.
  const which = (m) => `${m.again ? 'second' : 'first'} load${/(^|&)nocache\b/.test(m.query ?? '') ? ' with ?nocache' : ''}`;
  const loads = before && which(before) !== which(after) ? ` (the ${which(after)} against the ${which(before)})` : after.again ? ` (the ${which(after)})` : '';
  // The start card's shader step on its own (#2034), the longest behind the card, where both sides timed it.
  const shaders = l.shadersS !== undefined ? `, of it ${cell(l.shadersS, lb.shadersS, NOISE.readyS, s2)} s "Preparing shaders…"` : '';
  if (after.load) lines.push('', `Load${loads}: ${cell(l.readyS, lb.readyS, NOISE.readyS, s2)} s to Ready${shaders}, ${cell(l.mb, lb.mb, NOISE.mb, ms1)} MB fetched.`);
  // What the game allocates (`--alloc`, #1785): MB a second and KB a frame at each place, before and after.
  const alloc = Object.entries(after.alloc ?? {}).map(([place, a]) => {
    const b = before?.alloc?.[place] ?? {};
    return `${place} ${cell(a.mbS, b.mbS, NOISE.allocMbS, ms1)} MB a second, ${cell(a.kbFrame, b.kbFrame, NOISE.allocKb, n0)} KB a frame`;
  });
  if (alloc.length) lines.push('', `Allocated: ${alloc.join('; ')}.`);
  const play = playReport(after.play, before?.play);
  if (play.length) lines.push('', ...play);
  const memory = memoryReport(after, before);
  if (memory.length) lines.push('', ...memory);
  // The two stages the features run in (`--stages`, #1892), before and after.
  const stageOf = (s, n) => s?.stages?.find(([m]) => m === n)?.[1];
  for (const n of ['farm features', 'girls']) {
    const at = Object.entries(after.spots).filter(([, s]) => stageOf(s, n) !== undefined).map(([spot, s]) => `${spot} ${cell(stageOf(s, n), stageOf(before?.spots?.[spot], n), NOISE.stageMs, s2)}`);
    if (at.length) lines.push('', `"${n}" ms a frame: ${at.join(', ')}.`);
  }
  const slow = Object.entries(after.spots).filter(([, s]) => s.slowest?.length).map(([spot, s]) => `${spot}: ${s.slowest.slice(0, 3).map((f) => `${f.name} ${f.ms.toFixed(2)}`).join(', ')}`);
  if (slow.length) lines.push('', `Slowest features (ms): ${slow.join('; ')}.`);
  const stutter = Object.entries(after.spots).filter(([, s]) => s.causes?.length).map(([spot, s]) => `${spot}: ${s.causes.join(' / ')}`);
  if (stutter.length) lines.push('', `Long frames and what caused them: ${stutter.join('; ')}.`);
  if (after.from) lines.push('', `Measured on ${after.from}.`);
  else if (after.throttle !== undefined || after.laptop) lines.push('', `Measured with ${measuredWith(after)}${after.laptop ? ' (`--laptop`, held to the laptop\'s frame)' : ''}.`);
  if (before) lines.push('', `Overall: ${verdict(after, before)}.`);
  const over = overBudget(after);
  if (over.length) lines.push('', `Over budget: ${over.join('; ')}.`);
  return lines.join('\n');
}

/**
 * A frame report from another machine (src/debug/frameReport.ts `parseReport`) as a result `report` prints: its spots, held to the laptop's
 * frame (`laptop`), as the report is for measuring an ordinary laptop, and measured `from` that machine, said in words. No `load`: its
 * Ready is a laptop's, which `LOCAL_BUDGETS.readyS` (the Mac's) would only call over, so it is in the lines above the table instead.
 */
export function fromReport(r) {
  const m = r.machine;
  const ratio = m.screen?.ratio ?? 1;
  const screen = m.drawn ? { width: Math.round(m.drawn.width / ratio), height: Math.round(m.drawn.height / ratio), deviceScaleFactor: ratio } : undefined;
  return { spots: r.spots, laptop: !!LOCAL_BUDGETS.laptopMs, ...(screen ? { screen } : {}), from: `${m.graphics || 'a machine'} (${m.browser ?? 'a browser'}), ${r.version} on ${r.date}` };
}

/** The lines `node tools/perfReport.mjs <file>` prints: the machine, then the table. */
export function pastedReport(text) {
  const r = parseReport(text);
  if (!r) return null;
  const m = r.machine;
  const head = [
    `Frame report from ${m.graphics || 'a machine whose browser does not name its graphics'}, ${m.cores ?? '?'} cores, ${m.browser ?? 'an unknown browser'}`,
    `Screen ${m.screen ? `${m.screen.width} by ${m.screen.height} at ${m.screen.ratio}x` : 'not given'}, drawn at ${m.drawn ? `${m.drawn.width} by ${m.drawn.height}` : 'a size not given'}; Ready in ${Number.isFinite(m.readyS) ? `${m.readyS.toFixed(1)} s` : 'a time not given'}.`,
    '',
  ];
  return head.join('\n') + report(fromReport(r));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2];
  if (!file) {
    console.error('perfReport: give the file a frame report was pasted into: node tools/perfReport.mjs <file>');
    process.exit(2);
  }
  const out = pastedReport(readFileSync(file, 'utf8'));
  if (!out) {
    console.error(`perfReport: no frame report in ${file} (its first line starts "Quad bike farm frame report")`);
    process.exit(1);
  }
  console.log(out);
}
