// Measures how the game runs on this machine's real GPU, for /perf (.claude/commands/perf.md) and anyone checking a change locally:
// time to "Ready" and MB fetched, then at each of the frame budget's spots (tools/frameBudget.mjs) the draw calls, triangles, ms a frame, the
// worst frame and the slowest features. Several runs, medians kept (tools/perfReport.mjs). It builds and serves the checkout itself.
//
//   node tools/perf.mjs --out after.json                 this checkout (built first)
//   node tools/perf.mjs --main --out before.json         origin/main, in a throwaway worktree beside this checkout
//   node tools/perf.mjs --compare before.json after.json the before-and-after table, without measuring
//   --runs 3 (default 2)  --dwell 2 (seconds held on each view, default 1.5)  --no-build (reuse dist/)  --profile 10 (a CPU profile of
//   10 s at the spawn, by function, or of the first 10 s of --play from the click; add --dev for readable names: the dev server, not a build,
//   so compare its numbers only with --dev ones). --profile shaders (with --dev) profiles the start card's "Preparing shaders…" step alone in
//   the first run's load and takes it apart: three.js's and the game's JavaScript, the calls into WebGL, the card's other work and the idle
//   waits (#2034); --profile "step:Settling the yard" any other step of the card the same way. The shader step's seconds are timed on every
//   run and shown beside Ready
//
//   --stages (where each frame's JS time goes at every spot, from the game's own frame breakdown)
//   --steps (the loading steps' timeline on the first run, to see which step a slow load spends its time in)
//   --again (the second load of the same farm in the same browser is the one measured: the first is loaded to "Ready" and the page loaded again,
//   as a player's second visit, with what the game keeps between loads and the browser's own caches warm; #1897. `--query nocache` with it
//   is the same second load with the game's store left out, which shows what the browser's caches alone do)
//   --barn (adds `barnLit`: inside the barn at 21:00 with the generator running and its lamps lit, measured last; #465)
//   --refits (each girl's clothes changed six ways and the longest frame each makes, tools/perfRefits.mjs; #872), --refits-only (no spots)
//   --day jeans or --day dungarees (with --refits: both girls in that for the day first, over the same top, to compare the two; #1761)
//   --alloc (what the game allocates, in a load of its own each run: Chrome's sampling heap profiler, collected objects included, 10 s sat in
//   the car at the spawn and 20 s on a quad ridden flat out; MB a second, KB a frame against `LOCAL_BUDGETS.allocKb`, and the fifteen
//   functions that allocate most themselves and the fifteen of the game's own with most under them; #1785. Names need --dev)
//   --throttle 3 (Chrome's CPU slowed that many times, as the smoke test's SMOKE_CPU_THROTTLE does; the GPU is not slowed)
//   --laptop (an ordinary laptop, provisionally: --throttle 2 with the page 1920 by 1080 at one pixel a point, held to the laptop's frame
//   in `LOCAL_BUDGETS`; #1779). The result records what it was measured with, and --compare refuses two measured differently
//   --play 60 (that many seconds in play sat at the spawn with everything running, from the click past the start card and before the
//   spots: how many frames went over 33 ms, the longest, and when each came and the cause the game names for it, src/core/stutters.ts; #1799,
//   and each still-merged root merged again in play, when, why, and which of its parts took it apart, src/world/staticMerge.ts; #1824)
//   --drive (with --play: the play is spent driving the lane rather than sat at the spawn: the car you sit in is put on it and carried along it
//   at `DRIVE.speed`, turning back at each end, and `updateMirrors` is averaged over every frame; #1811)
//   --click 0 (seconds after "Ready" to click past the start card, default 5: 0 is a player clicking the moment it shows, #1429)
//   --spots spawn,yard (only those of the frame budget's spots)
//   --spot gateway=-92.4,180.1 (a spot of your own by its x and z in metres, measured as the budget's are and named as given; as many as wanted, #998)
//   --short (the certified run's measurement, #1899: as the laptop, at `SHORT_SPOTS` only, one load, with the stages and none of the memory's
//   extra collections. The load and the click are not slowed, as only the frames at the spots are measured: the CPU is slowed just before them.
//   About a minute. tools/certify.mjs runs it on the branch and on main's build and holds the branch to tools/frameCheck.mjs)
//   --at <commit> (with --main: that commit rather than origin/main, as certify measures the commit its branch is on)
//
// Memory, on every run (#1894): the JavaScript heap after a forced collection at "Ready", after each spot and with --play at the click and at the
// end of the play, and what the graphics card holds (tools/gpuMemory.mjs, worked out in the page) at the same points but the spots' own, with
// the twenty biggest textures and geometries listed after the table. Held to `LOCAL_BUDGETS.heapMb`, `graphicsMb` and `growthMbMin`. The growth
// is measured past the ramp at the start of play (#2067): with --play 120 or more both are read a minute after the click too, what grew before
// it is given on a line of its own and only what grew after it is held to `growthMbMin`; a shorter play gives the ramp alone.
//
// CI can't do this (software GL makes ms meaningless); it holds draw calls and triangles only, in the smoke test.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createServer, preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { BUDGET_FARM, MEASURE_ARGS, measureInPage } from './frameBudget.mjs';
import { LOAD_TIMEOUT_MS, PROTOCOL_TIMEOUT_MS, chromePath } from './frameBudgetRun.mjs';
import { ALLOC_PLACES, LAPTOP, MAC_SCREEN, MEMORY_RAMP_S, RATE_MIN_PLAY_S, allocLists, allocSummary, combineRuns, incomparable, memoryLists, report } from './perfReport.mjs';
import { gpuMemory } from './gpuMemory.mjs';
import { SHORT_SPOTS } from './frameCheck.mjs';
import { REFIT_CHANGES, combineRefits, refitReport, refitsInPage } from './perfRefits.mjs';

const args = process.argv.slice(2);
const arg = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

if (args.includes('--compare')) {
  const [before, after] = args.filter((a) => a.endsWith('.json'));
  const refused = incomparable(read(before), read(after));
  if (refused) {
    console.error(`perf: not compared: ${refused}`);
    process.exit(1);
  }
  console.log(report(read(after), read(before)) + refitReport(read(after).refits, read(before).refits));
  process.exit(0);
}

const here = resolve(dirname(new URL(import.meta.url).pathname), '..');
// --short (#1899): the certified run's own, as the laptop at three spots in one load, with their stages.
const short = args.includes('--short');
const runs = Number(arg('--runs', short ? 1 : 2));
const dwell = Number(arg('--dwell', 1.5));
// `--profile shaders` (#2034): the start card's "Preparing shaders…" step alone, from when the card says it to when it moves on, taken apart;
// `--profile "step:Settling the yard"` any other step of the card the same way, by the start of its line.
const profiled = String(arg('--profile', 0));
const profileStepLine = profiled === 'shaders' ? 'Preparing shaders' : profiled.startsWith('step:') ? profiled.slice(5) : null;
const profileSeconds = profileStepLine ? 0 : Number(profiled);
const dev = args.includes('--dev');
const query = arg('--query', ''); // more of the URL's query, as `body=flat`, to measure a flag
const steps = args.includes('--steps');
const again = args.includes('--again');
const refitsOnly = args.includes('--refits-only');
const refits = refitsOnly || args.includes('--refits');
const refitDay = args.includes('--day') ? args[args.indexOf('--day') + 1] : null;
if (refitDay && !['jeans', 'dungarees'].includes(refitDay)) throw new Error(`--day is jeans or dungarees, not ${refitDay}`);
const alloc = args.includes('--alloc');
const playSeconds = Number(arg('--play', 0));
const clickAfter = Number(arg('--click', 5));
const drive = args.includes('--drive');
// Where and how fast --drive goes: from 30 m along the lane, about 30 mph.
const DRIVE = { from: 30, speed: 13 };
const SHADER_STEP = 'Preparing shaders'; // the start card's line for the shader step (src/start/finishing.ts), timed on every run (#2034)
// The functions that ask for programs behind the card (src/core/shaderPrep.ts, gameShaders.ts) and three.js's own that they call: time with any
// of them on the stack is the preparing itself, the rest the card's other work in the same seconds. Names need --dev.
const PREPARING = /^(prepareGameShaders|prepareShaders|prepareShadowShaders|prepareApart|prepareCoated|readyGarmentShaders|compileAsync|checkMaterialsReady)$/;
if (args.includes('--short') && (playSeconds || args.includes('--alloc') || args.includes('--refits'))) throw new Error('--short measures the spots alone: leave out --play, --alloc and --refits');
if (drive && !playSeconds) throw new Error('--drive drives the lane during --play: give --play <seconds> too');
if (!(clickAfter >= 0)) throw new Error(`--click takes a number of seconds after "Ready", not ${arg('--click')}`);
if (!(playSeconds >= 0)) throw new Error(`--play takes a number of seconds, not ${arg('--play')}`);
// What it is measured with (#1779): the CPU slowed (`--throttle`) and the page's size, the Mac's own unless `--laptop` stands in for a laptop.
const laptop = short || args.includes('--laptop');
const throttle = Number(arg('--throttle', laptop ? LAPTOP.throttle : 1));
if (!(throttle >= 1)) throw new Error(`--throttle takes a number of times to slow the CPU, 1 or more, not ${arg('--throttle')}`);
if (laptop && throttle !== LAPTOP.throttle) throw new Error(`--laptop is --throttle ${LAPTOP.throttle}; give one or the other`);
const screen = laptop ? LAPTOP.screen : MAC_SCREEN;
const git = (...a) => execFileSync('git', a, { cwd: here, encoding: 'utf8' }).trim();

// --main: origin/main checked out on its own, sharing this checkout's node_modules. Never the main checkout itself, which other sessions edit.
let root = here;
let throwaway = null;
// `--spot gateway=-92.4,180.1` (#998, as many as wanted): a spot of your own, stood at that x and z in metres and measured like the budget's, so a
// place with no budget spot is measured on both builds from the same ground. With --spots only those are measured, with it; without, after the budget's.
const placed = Object.fromEntries(args.flatMap((a, i) => (a === '--spot' ? [args[i + 1]] : [])).map((s) => {
  const m = /^(\w+)=(-?[\d.]+),(-?[\d.]+)$/.exec(s ?? '');
  if (!m) throw new Error(`--spot: say it as name=x,z in metres, not "${s}"`);
  return [m[1], { x: Number(m[2]), z: Number(m[3]) }];
}));
const givenSpots = short ? SHORT_SPOTS : arg('--spots')?.split(',');
const onlySpots = givenSpots || Object.keys(placed).length ? [...new Set([...(givenSpots ?? MEASURE_ARGS.spots), ...Object.keys(placed)])] : undefined;
const unknownSpot = onlySpots?.find((s) => !MEASURE_ARGS.spots.includes(s) && !placed[s]);
if (unknownSpot) throw new Error(`--spots: no spot ${unknownSpot} (${MEASURE_ARGS.spots.join(', ')})`);
if (args.includes('--main')) {
  git('fetch', '-q', 'origin', 'main');
  throwaway = resolve(here, '..', `${here.split('/').pop()}-perf-main`);
  if (existsSync(throwaway)) git('worktree', 'remove', '--force', throwaway);
  git('worktree', 'add', '-q', '--detach', throwaway, arg('--at', 'origin/main'));
  symlinkSync(resolve(here, 'node_modules'), resolve(throwaway, 'node_modules'));
  root = throwaway;
}

try {
  if (!dev && (!args.includes('--no-build') || !existsSync(resolve(root, 'dist')))) {
    console.error(`perf: building ${root === here ? 'this checkout' : arg('--at', 'origin/main')}...`);
    execFileSync('npx', ['vite', 'build', '--logLevel', 'error'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  }
  const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const all = [];
  for (let i = 0; i < runs; i++) {
    console.error(`perf: run ${i + 1} of ${runs}...`);
    const r = await measureOnce(root, i === 0 ? (profileStepLine ? 'step' : profileSeconds) : 0, i === 0 && steps);
    if (alloc) r.alloc = await allocOnce(root);
    if (r.play?.spares) console.error(`perf: run ${i + 1}: the lane's spares: ${r.play.spares}`);
    for (const m of r.play?.merges ?? []) {
      const parts = Object.entries(m.parts).map(([p, n]) => `${p} ${n}×`).join(', ');
      const at = m.at?.length ? ` (at ${m.at.map((s, j) => `${s} s ${m.why[j]}`).join(', ')})` : '';
      console.error(`perf: run ${i + 1}: ${m.root} merged again ${m.merges}× in play${at}${parts ? `, taken apart by ${parts}` : ''}`);
    }
    all.push(r);
  }
  const result = { commit, dev, at: new Date().toISOString(), machine: `${process.platform} ${process.arch}`, runs, throttle, screen, laptop, again, query, click: clickAfter, ...(short ? { short } : {}), ...combineRuns(all) };
  if (short) delete result.load; // its load is unslowed and not what it measures
  if (playSeconds && !result.play) console.error('perf: play: nothing measured');
  if (refits) result.refits = combineRefits(all.map((r) => r.refits));
  if (refits && refitDay) result.refitDay = refitDay;
  if (arg('--out')) writeFileSync(arg('--out'), JSON.stringify(result, null, 1));
  console.log((refitsOnly ? '' : report(result)) + (result.refitDay ? `\nRefits on a ${result.refitDay} day` : '') + refitReport(result.refits));
  for (const [place, a] of Object.entries(result.alloc ?? {})) console.log(`\n${allocLists(place, a)}`);
  if (result.memory) console.log(`\n${memoryLists(result.memory)}`);
} finally {
  if (throwaway) {
    git('worktree', 'remove', '--force', throwaway);
    rmSync(throwaway, { recursive: true, force: true });
  }
}
process.exit(0);

/**
 * One load of the game in `root`, served and opened in Chrome on this Mac's GPU, up to "Ready": { server, browser, page, readyS, bytes, marks }.
 * The farm is the smoke test's: seed 3, sunny, mid-afternoon. The caller closes it with `close(opened)`.
 */
async function openGame(root, profileShaderStep = false) {
  const executablePath = chromePath();
  if (!executablePath) throw new Error('no Chrome found. Set CHROME_PATH.');
  let server;
  if (dev) {
    server = await createServer({ root, server: { port: 0, strictPort: false }, logLevel: 'error' });
    await server.listen();
  } else server = await preview({ root, build: { outDir: resolve(root, 'dist') }, preview: { port: 0, strictPort: false }, logLevel: 'error' });
  const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
  // A play is one call into the page, so Puppeteer's own 180 s cut off `--play 600` (#2025): the smoke test's limit, or the play and five
  // minutes if longer, slowed as the CPU is.
  const protocolTimeout = Math.max(PROTOCOL_TIMEOUT_MS, (playSeconds + 300) * 1000 * throttle);
  const browser = await puppeteer.launch({ executablePath, headless: 'new', protocolTimeout, args: [...gpu, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${screen.width},${screen.height}`] });
  const opened = { server, browser, bytes: 0, marks: [] };
  try {
    const page = (opened.page = await browser.newPage());
    await page.setViewport(screen);
    // Slowed from before the page loads, so "Ready" is the slowed machine's too (tools/smoke.mjs does the same for SMOKE_CPU_THROTTLE).
    opened.slow = async () => (await page.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate: throttle });
    if (throttle > 1 && !short) await opened.slow();
    page.on('pageerror', (e) => console.error('perf: page error:', e.message));
    await page.evaluateOnNewDocument(() => {
      speechSynthesis.speak = () => {};
      localStorage.clear();
    });
    page.on('response', (r) => { opened.bytes += Number(r.headers()['content-length'] || 0); });
    let t0 = Date.now();
    const shaderStep = profileShaderStep ? await profileStep(page, opened, profileStepLine) : null;
    // The loading screen's steps as they show, so "Ready" is timed when it appears (the page's load event can come later).
    await page.exposeFunction('perfStep', (s) => {
      opened.marks.push([(Date.now() - t0) / 1000, s]);
      shaderStep?.(s);
    });
    await page.evaluateOnNewDocument(() => {
      let last = '';
      new MutationObserver(() => {
        const s = document.getElementById('overlay-status')?.textContent;
        if (s !== last) window.perfStep?.((last = s));
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    // With --again the first load is only to fill what is kept between loads (#1897): the second, in the same browser, is the one measured.
    for (let pass = again ? 2 : 1; pass > 0; pass--) {
      t0 = Date.now();
      opened.marks = [];
      opened.bytes = 0;
      await page.goto(`${server.resolvedUrls.local[0]}?smoke&${BUDGET_FARM}${query ? `&${query}` : ''}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.game?.companions && document.getElementById('overlay-status')?.textContent === 'Ready', { timeout: LOAD_TIMEOUT_MS, polling: 50 });
      opened.readyS = opened.marks.find(([, s]) => s === 'Ready')?.[0] ?? (Date.now() - t0) / 1000;
    }
    return opened;
  } catch (e) {
    await close(opened);
    throw e;
  }
}

/** The heap after a forced collection, in MB, read from outside the page (#1894): Chrome's own figure, not the coarse `performance.memory`. */
async function heapNow(page) {
  page.heapSession ??= await page.createCDPSession();
  await page.heapSession.send('HeapProfiler.collectGarbage');
  const { usedSize } = await page.heapSession.send('Runtime.getHeapUsage');
  return usedSize / 1e6;
}

/** The heap and what the graphics card holds, at one point (#1894). */
async function memoryAt(page) {
  return { heapMb: await heapNow(page), graphics: await page.evaluate(graphicsInPage, gpuMemory.toString()) };
}

/**
 * `gpuMemory` run on the game's scene, with the render targets it can't find there: each vehicle's mirrors' pictures (made when you first sit
 * in it, and kept while it is out of the scene) and the sky's cube and the environment filtered from it. Given the function's text, as the
 * page has none of the tool's modules.
 */
function graphicsInPage(source) {
  const gpuMemory = (0, eval)(`(${source})`);
  const g = window.game;
  const targets = [];
  for (const u of g.units ?? []) for (const gl of g.mirrorViewOf?.(u)?.glasses ?? []) if (gl.target) targets.push({ target: gl.target, kind: 'mirror', name: `${u.id} mirror` });
  const env = g.world?.sky?.env;
  if (env?.cube) targets.push({ target: env.cube, kind: 'target', name: 'sky cube' });
  if (env?.target) targets.push({ target: env.target, kind: 'target', name: 'sky environment' });
  // The filter's own scratch picture, the environment's size, which three.js keeps between bakes.
  const pingPong = env?.pmrem?._pingPongRenderTarget;
  if (pingPong) targets.push({ target: pingPong, kind: 'target', name: 'sky filter' });
  const canvas = g.renderer.domElement;
  const gl = g.renderer.getContext();
  const samples = gl.getParameter(gl.SAMPLES); // the screen's own antialiasing samples, 0 without
  // Sent to the card: three.js marks a texture, and a render target's, with `__webglTexture` when it makes it. `has` first, as `get` adds an entry.
  const props = g.renderer.properties;
  const onCard = (t) => !!t && props.has(t) && props.get(t).__webglTexture !== undefined;
  return gpuMemory(g.scene, { targets, screen: { width: canvas.width, height: canvas.height, samples }, info: g.renderer.info.memory, onCard });
}

async function close({ browser, server }) {
  await browser.close();
  await (server.close?.() ?? server.httpServer.close());
}

/** Past the start card as a player is: a few seconds on it first, as what the game builds behind it is done by then (shaders #372, the lane's vehicles #532).
 * Each wait is as many times longer as the CPU is slowed, so a slowed run settles as far as an unslowed one. */
async function clickThrough(page, settle = true) {
  const slowedBy = short ? 1 : throttle; // --short slows the CPU only after the click
  await new Promise((ok) => setTimeout(ok, clickAfter * 1000 * slowedBy));
  await page.evaluate(() => {
    const o = document.getElementById('overlay');
    o.classList.add('hidden');
    o.style.display = 'none';
    game.audioHub.params.muted = true;
  });
  if (settle) await new Promise((ok) => setTimeout(ok, 4000 * slowedBy)); // shaders and the first frames' building settle
}

/** One load of the built game in `root`: { load: { readyS, mb, heapMb }, spots }. */
async function measureOnce(root, profileFor, showSteps) {
  const opened = await openGame(root, profileFor === 'step');
  const { page, marks, readyS } = opened;
  if (profileFor === 'step') profileFor = 0; // taken in the load, and said below
  try {
    // The shader step's own time (#2034), on every run: the longest step behind the card, and the one a change to it is held to.
    const shadersS = stepSeconds(marks, SHADER_STEP);
    // And what the game says it spent it on, where it says (`g.shaderPrep`, src/core/gameShaders.ts): a build from before #2034 gives the total alone.
    const shaderPrep = await page.evaluate(() => window.game?.shaderPrep ?? null);
    if (opened.shaderProfile) console.error(shaderSplit(await opened.shaderProfile, shaderPrep));
    // Each step once, at the time it first showed (a step that counts "3/14" shows once per count otherwise).
    const seen = new Set();
    for (const [t, s] of showSteps ? marks.filter(([, s]) => s) : []) {
      const step = s.replace(/\s*\d+\/\d+$/, '');
      if (!seen.has(step)) seen.add(step), console.error(`perf: ${t.toFixed(2).padStart(6)} s  ${s}`);
    }
    // And inside "Building world…", which is one step on the screen: each part the game timed (core/loadSteps.ts, #1107), slowest first.
    if (showSteps) {
      const parts = await page.evaluate(() => performance.getEntriesByType('measure').filter((e) => e.name.startsWith('load · ')).map((e) => [e.name.slice(7), e.duration]));
      const sum = new Map();
      for (const [n, ms] of parts) sum.set(n, (sum.get(n) ?? 0) + ms);
      for (const [n, ms] of [...sum].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.error(`perf: ${(ms / 1000).toFixed(2).padStart(6)} s  ${n}`);
    }
    const heapMb = await page.evaluate(() => (performance.memory ? performance.memory.usedJSHeapSize / 1e6 : undefined));
    const memory = short ? undefined : { ready: await memoryAt(page) };
    // A minute of play starts at the click (#1799): the first seconds are what a player feels most (#1429), and the settling wait hid them.
    await clickThrough(page, !playSeconds);
    // The memory at the click, before the play is timed, so the collection it forces isn't one of its long frames.
    if (playSeconds) Object.assign(memory, { start: await memoryAt(page), seconds: playSeconds, rampS: MEMORY_RAMP_S });
    // And a minute on, past the ramp at the start of play (#2067), when the play goes on long enough to measure a minute's growth after it: the
    // play calls out for it and doesn't count its frames while it is read.
    const minuteAt = playSeconds >= RATE_MIN_PLAY_S ? MEMORY_RAMP_S : 0;
    if (minuteAt) await page.exposeFunction('perfMinute', async () => void (memory.minute = await memoryAt(page)));
    // With --play, the profile is of the play's first seconds, from the click, so it names what makes them long.
    const [played] = await Promise.all([playSeconds ? page.evaluate(playInPage, playSeconds, drive ? DRIVE : null, minuteAt) : undefined, playSeconds && profileFor ? profile(page, profileFor, 'from the click') : undefined]);
    if (playSeconds) memory.end = await memoryAt(page);
    if (profileFor && !playSeconds) await profile(page, profileFor);
    await page.exposeFunction('perfHeap', () => heapNow(page)); // measureInPage's heap after each spot
    if (short && throttle > 1) await opened.slow();
    const spots = [...(onlySpots ?? MEASURE_ARGS.spots), ...(args.includes('--barn') ? ['barnLit'] : [])];
    const r = refitsOnly ? { spots: {} } : await page.evaluate(measureInPage, { ...MEASURE_ARGS, spots, frames: 10, dwell, movers: false, heap: !short, placed });
    if (!refitsOnly && memory) memory.spots = await memoryAt(page);
    if (r.error) throw new Error(r.error);
    const refitTimes = refits ? await page.evaluate(refitsInPage, { changes: REFIT_CHANGES, day: refitDay }) : undefined;
    for (const n of r.notes ?? []) console.error(`perf: ${n}`);
    if (args.includes('--stages') || short) for (const [spot, v] of Object.entries(r.spots)) console.error(`perf: ${spot} stages (ms): ${(v.stages ?? []).map(([n, ms]) => `${n} ${ms}`).join(', ')}`);
    return { load: { readyS, shadersS, shaderPrep, mb: opened.bytes / 1e6, heapMb }, spots: r.spots, refits: refitTimes, memory, ...(played ? { play: played } : {}) };
  } finally {
    await close(opened);
  }
}

/**
 * `seconds` of play sat at the spawn from the click past the start card, as the game opens, with everything running (#1799): every frame the game records and every long frame's
 * cause as it names them. Read by wrapping the game's own `frameStats.record` and `stutters.log.note` for the while, so a build of main from
 * before this measures the same way; `stutters.log` keeps only the last five, and a minute has more. With `minuteAt`, that many seconds in it
 * calls `perfMinute` for the memory past the ramp at the start of play (#2067), and counts no frame from then until two frames after it is back,
 * as the collection it forces and the graphics' walk make a long one that isn't the game's.
 */
async function playInPage(seconds, drive, minuteAt) {
  const g = window.game;
  const out = { seconds, frames: 0, longFrames: 0, longestMs: 0, causes: [] };
  const t0 = performance.now();
  // The mirrors' own time each frame, from the frame guard before it folds the frame in (#1811): their average and their longest.
  const endFrame = g.guard.endFrame;
  const mirrors = { ms: 0, frames: 0, maxMs: 0, all: 0 };
  g.guard.endFrame = function () {
    mirrors.all++;
    const ms = this.frame.get('updateMirrors');
    if (ms !== undefined) {
      mirrors.ms += ms;
      mirrors.frames++;
      mirrors.maxMs = Math.max(mirrors.maxMs, ms);
    }
    return endFrame.call(this);
  };
  // --drive: the car you sit in carried along the lane, each frame, at a steady speed (a manual car's pedals and gears are not worth
  // scripting for this: what the mirrors cost turns on the view moving, not on how). It turns back at either end.
  let driving = null;
  let driven = null;
  if (drive) {
    const unit = g.riddenUnit;
    const lane = g.world.roads?.road('lane');
    if (!unit || !lane) out.drive = { error: !unit ? 'not sat at the wheel of anything' : 'no lane' };
    else {
      driven = unit;
      out.drive = { vehicle: unit.id, mirrors: g.mirrorViewOf(unit).count, speed: drive.speed, metres: 0, pictures: -g.mirrorViewOf(unit).pictures };
      let s = drive.from;
      let dir = 1;
      let last = performance.now();
      const step = () => {
        if (!driving) return;
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        s += dir * drive.speed * dt;
        out.drive.metres += drive.speed * dt;
        if (s > lane.length - drive.from) dir = -1;
        if (s < drive.from) dir = 1;
        const p = g.world.roads.pointAt('lane', s);
        const tx = p.tx * dir;
        const tz = p.tz * dir;
        unit.quad.placeAt(p.x, p.z, Math.atan2(tx, tz));
        unit.quad.physics.body.setLinvel({ x: tx * drive.speed, y: 0, z: tz * drive.speed }, true);
        driving = requestAnimationFrame(step);
      };
      driving = requestAnimationFrame(step);
    }
  }
  const record = g.frameStats.record;
  const note = g.stutters?.log.note;
  let reading = false; // the memory a minute on being read (#2067): its frames aren't the game's
  g.frameStats.record = function (at, ms) {
    if (reading) return record.call(this, at, ms);
    out.frames++;
    if (ms > 33) out.longFrames++; // LONG_FRAME_MS (src/core/frameStats.ts)
    out.longestMs = Math.max(out.longestMs, ms);
    return record.call(this, at, ms);
  };
  if (note) g.stutters.log.note = function (at, ms, cause) {
    if (!reading) out.causes.push({ ms: Math.round(ms * 10) / 10, cause, s: Math.round((performance.now() - t0) / 100) / 10 }); // s: seconds after the click
    return note.call(this, at, ms, cause);
  };
  // Each still-merge root merged again in play, and each merged part whose change took its root apart, with what changed (#1824). Watched from
  // outside the merge, so it measures origin/main the same way.
  const merge = g.world?.farDetail?.merge;
  const merges = new Map(); // label -> { merges, at: [seconds after the click], why: [], parts: Map(part -> count) }
  const labelOf = (root) => {
    const unit = g.units?.find((u) => u.quad?.model === root);
    return unit ? `${root.name} ${unit.id}` : root.name;
  };
  const tally = (root) => {
    const label = labelOf(root);
    if (!merges.has(label)) merges.set(label, { merges: 0, at: [], why: [], parts: new Map() });
    return merges.get(label);
  };
  const partOf = (m, root) => {
    const names = [];
    for (let o = m; o && o !== root; o = o.parent) if (o.name) names.unshift(o.name);
    return names.join('/') || m.geometry?.type || 'mesh';
  };
  const update = merge?.update;
  const install = merge?.install;
  if (merge) {
    merge.update = function (root, ...rest) {
      const e = this.roots.get(root);
      const before = e && new Map([...e.merged].map((m) => [m, { ...e.seen.get(m) }]));
      const mergedAt = e?.mergedAt;
      const was = e && new Set([...e.merged, ...e.left]);
      const job = e?.job;
      const retry = e && this.retry.has(e);
      const result = update.call(this, root, ...rest);
      const now = this.roots.get(root);
      if (now?.job && now.job !== job) {
        // why it is merged again: a group that had gone without a spare, or how many meshes came in and went out against what was merged
        const came = [...now.job.want].filter((m) => !was?.has(m)).length;
        const went = [...(was ?? [])].filter((m) => !now.job.want.has(m) && !(e.seen.get(m)?.since > mergedAt)); // not those that changed
        now.job.why = `${retry ? 'spare, ' : ''}+${came} -${went.length}${went.length ? ` ${went.slice(0, 3).map((m) => partOf(m, root) + (e.seen.has(m) ? '' : ' unseen')).join(' ')}` : ''}`;
      }
      for (const [m, was] of before ?? []) {
        const s = e.seen.get(m);
        if (s && s.since <= mergedAt) continue;
        const how = !s ? 'gone' : s.shown !== was.shown ? 'shown' : s.layers !== was.layers ? 'layers' : s.geometry !== was.geometry ? 'geometry'
          : s.versions !== was.versions ? 'vertices' : s.material !== was.material ? 'material' : s.cast !== was.cast || s.receive !== was.receive ? 'shadow' : 'moved';
        const parts = tally(root).parts;
        const key = `${partOf(m, root)} (${how})`;
        parts.set(key, (parts.get(key) ?? 0) + 1);
      }
      return result;
    };
    merge.install = function (e, ...rest) {
      const t = tally(e.root);
      t.merges++;
      t.at.push(Math.round((performance.now() - t0) / 100) / 10);
      t.why.push(e.job.why ?? '?');
      return install.call(this, e, ...rest);
    };
  }
  try {
    if (minuteAt) {
      await new Promise((ok) => setTimeout(ok, minuteAt * 1000));
      reading = true;
      await window.perfMinute();
      for (let i = 0; i < 2; i++) await new Promise((ok) => requestAnimationFrame(ok));
      reading = false;
    }
    await new Promise((ok) => setTimeout(ok, (seconds - (minuteAt || 0)) * 1000));
  } finally {
    if (merge) {
      merge.update = update;
      merge.install = install;
    }
    g.frameStats.record = record;
    if (note) g.stutters.log.note = note;
    g.guard.endFrame = endFrame;
    if (driving) cancelAnimationFrame(driving);
    if (driven) out.drive.pictures += g.mirrorViewOf(driven).pictures; // pictures drawn while it drove
    driving = null;
  }
  out.mirrorsMs = mirrors.all ? mirrors.ms / mirrors.all : 0; // over every frame played, a mirror drawn or not
  out.mirrorsMaxMs = mirrors.maxMs;
  out.spares = g.trafficHost?.view.describeSpares(); // the most of each of the lane's bodies out at once, and any copied in play (#1827)
  out.merges = [...merges].filter(([, t]) => t.merges || t.parts.size)
    .map(([root, t]) => ({ root, merges: t.merges, at: t.at, why: t.why, parts: Object.fromEntries([...t.parts].sort((a, b) => b[1] - a[1])) }))
    .sort((a, b) => b.merges - a.merges);
  return out;
}

/**
 * What the game allocates (#1785), in a load of its own so the ride can't move anything the spots count: Chrome's sampling heap profiler with
 * the objects minor and major collections took included (left out, a rate made of short-lived rubbish reads as almost nothing), first sat in
 * the car at the spawn as the game opens, then on the fleet's first quad with its engine started and the throttle held. Each place's totals
 * and lists, from `allocSummary`.
 */
async function allocOnce(root) {
  const opened = await openGame(root);
  const { page } = opened;
  try {
    await clickThrough(page);
    const cdp = await page.createCDPSession();
    await page.evaluate(() => { window.__frames = 0; const f = () => { window.__frames++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    // The game's own code: its files under src/ on the dev server; in a build everything is one bundle, three.js in it too.
    const own = (url) => (dev ? url.includes('/src/') : url.includes('/assets/'));
    const sample = async (seconds) => {
      await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMinorGC: true, includeObjectsCollectedByMajorGC: true });
      const f0 = await page.evaluate(() => window.__frames);
      await new Promise((ok) => setTimeout(ok, seconds * 1000));
      const frames = (await page.evaluate(() => window.__frames)) - f0;
      const { profile } = await cdp.send('HeapProfiler.stopSampling');
      return allocSummary(profile, { seconds, frames, own });
    };
    const out = {};
    out.spawn = await sample(ALLOC_PLACES.spawn);
    const mounted = await page.evaluate(async () => {
      const g = game;
      const u = g.units.find((x) => !g.bigs.of(x)); // the fleet's quads come first, the bigger vehicles after
      if (!u) return 'no quad on this farm';
      for (let i = 0; i < 20 && g.boardUnit; i++) {
        if (g.riddenUnit) g.tryDismount();
        else g.getOffBack();
        if (g.boardUnit) await new Promise((ok) => setTimeout(ok, 250));
      }
      const at = u.quad.position;
      g.player.moveTo({ x: at.x + 2, y: g.world.groundHeightAt(at.x + 2, at.z) + 0.5, z: at.z });
      g.mount(u);
      if (g.riddenUnit !== u) return `could not get on ${u.id}`;
      g.console.host.vehicleVerb(u.id, 'start');
      await new Promise((ok) => setTimeout(ok, 2000)); // it catches
      g.input.down.add('KeyW');
      return '';
    });
    if (mounted) console.error(`perf: alloc: no ride measured: ${mounted}`);
    else {
      out.ride = await sample(ALLOC_PLACES.ride);
      // Still moving at the end, or stopped against something with the throttle held: both allocate, but say which it was.
      const speed = await page.evaluate(() => Math.abs(game.riddenUnit?.quad.speed ?? 0));
      console.error(`perf: alloc: the quad was doing ${speed.toFixed(1)} m/s at the end of the ride`);
    }
    return out;
  } finally {
    await close(opened);
  }
}

/** Seconds from the card first showing a line starting `step` to its next other line, or undefined if it never showed or never moved on. */
function stepSeconds(marks, step) {
  const i = marks.findIndex(([, s]) => s?.startsWith(step));
  const j = marks.findIndex(([, s], k) => k > i && s && !s.startsWith(step));
  return i < 0 || j < 0 ? undefined : marks[j][0] - marks[i][0];
}

/**
 * A CPU profile of one of the start card's steps (#2034): started when the card first shows a line starting `step` and stopped when it shows
 * another, so it is that step alone. Returns what the card's lines are handed to; the profile lands on `opened.shaderProfile`.
 */
async function profileStep(page, opened, step) {
  const cdp = await page.createCDPSession();
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  let chain = Promise.resolve();
  let on = false;
  return (line) => {
    const inStep = !!line?.startsWith(step);
    if (inStep && !on && !opened.shaderProfile) {
      on = true;
      chain = chain.then(() => cdp.send('Profiler.start'));
    } else if (!inStep && on) {
      on = false;
      opened.shaderProfile = chain.then(() => cdp.send('Profiler.stop')).then((r) => r.profile);
    }
  };
}

/**
 * The shader step's profile taken apart (#2034): the preparing's own JavaScript (three.js working out each program and the game asking), its
 * calls into WebGL (handing the driver each program, and waiting on it where a call has to), the card's other work in the same seconds (its
 * frames, the belts, what is built ahead), the time the page sat idle (the pauses between slices and the waits for the driver's compile and
 * link, which happen off the page's thread) and the collector. With the game's own split of the same step (`shaderPrep`) where it gives one.
 */
function shaderSplit(prof, prep) {
  const byId = new Map(prof.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/.*\/(src|node_modules|\.vite|assets)\//, '$1/').replace(/\?.*/, '')}:${n.callFrame.lineNumber + 1}`;
  const parts = { js: 0, webgl: 0, other: 0, idle: 0, gc: 0, program: 0 };
  const webgl = new Map();
  const js = new Map();
  const other = new Map();
  prof.samples.forEach((id, i) => {
    const us = prof.timeDeltas[i + 1] ?? 0;
    const leaf = byId.get(id);
    const name = leaf.callFrame.functionName;
    if (name === '(idle)') return void (parts.idle += us);
    if (name === '(garbage collector)') return void (parts.gc += us);
    if (name === '(program)' || name === '(root)') return void (parts.program += us);
    let preparing = false;
    let game = null;
    for (let cur = id; cur != null; cur = parent.get(cur)) {
      const n = byId.get(cur);
      if (PREPARING.test(n.callFrame.functionName)) preparing = true;
      if (!game && /\/src\//.test(n.callFrame.url)) game = key(n);
    }
    const native = leaf.callFrame.url === '';
    const add = (m, k) => m.set(k, (m.get(k) ?? 0) + us);
    if (!preparing) return void (parts.other += us, add(other, game ?? key(leaf)));
    if (native) return void (parts.webgl += us, add(webgl, name));
    parts.js += us;
    add(js, key(leaf));
  });
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  const s = (us) => `${(us / 1e6).toFixed(2).padStart(6)} s`;
  const pc = (us) => `${Math.round((100 * us) / total)}%`.padStart(4);
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => `  ${s(us)}  ${k}`).join('\n');
  const lines = [
    `perf: the "${profileStepLine}…" step profiled, ${s(total)} in all${prep ? `, ${prep.programs} programs` : ''}`,
    `${s(parts.js)} ${pc(parts.js)}  preparing: three.js working out each program and the game asking (JavaScript)`,
    `${s(parts.webgl)} ${pc(parts.webgl)}  preparing: calls into WebGL (programs handed to the driver, and waits on it)`,
    `${s(parts.other)} ${pc(parts.other)}  the card's other work in the same seconds (its frames, the belts, what is built ahead)`,
    `${s(parts.idle)} ${pc(parts.idle)}  idle (the pauses between slices, and the waits for the driver's compile and link off the page's thread)`,
    `${s(parts.gc)} ${pc(parts.gc)}  garbage collection`,
    `${s(parts.program)} ${pc(parts.program)}  the browser's own (program)`,
  ];
  if (prep?.split) lines.push(`the game's own split: ${Object.entries(prep.split).map(([k, ms]) => `${k} ${(ms / 1000).toFixed(2)} s`).join(', ')}${prep.pauses ? `, in ${prep.pauses} pauses` : ''}`);
  lines.push('PREPARING, SELF (JavaScript)', top(js, 20), 'PREPARING, CALLS INTO WEBGL', top(webgl, 10), "THE CARD'S OTHER WORK, BY THE GAME'S FUNCTION", top(other, 12));
  return lines.join('\n');
}

/** A CPU profile of the spawn view for `seconds`, printed by function: inclusive time in the game's code and self time anywhere. */
async function profile(page, seconds, when = 'at the spawn') {
  const cdp = await page.createCDPSession();
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await page.evaluate(() => { window.__frames = 0; const f = () => { window.__frames++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await cdp.send('Profiler.start');
  await new Promise((ok) => setTimeout(ok, seconds * 1000));
  const { profile: prof } = await cdp.send('Profiler.stop');
  const frames = Math.max(1, await page.evaluate(() => window.__frames));
  const byId = new Map(prof.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const self = new Map();
  prof.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (prof.timeDeltas[i] ?? 0)));
  const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/.*\/(src|node_modules|\.vite|assets)\//, '$1/').replace(/\?.*/, '')}:${n.callFrame.lineNumber + 1}`;
  const incl = new Map();
  const selfF = new Map();
  for (const [id, t] of self) {
    selfF.set(key(byId.get(id)), (selfF.get(key(byId.get(id))) ?? 0) + t);
    const seen = new Set();
    for (let cur = id; cur != null; cur = parent.get(cur)) {
      const k = key(byId.get(cur));
      if (!seen.has(k)) incl.set(k, (incl.get(k) ?? 0) + t), seen.add(k);
    }
  }
  const ms = (t) => `${(t / 1000 / frames).toFixed(2).padStart(6)} ms/f`;
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, t]) => `${ms(t)}  ${k}`).join('\n');
  console.error(`perf: profile of ${seconds} s ${when}, ${frames} frames\nINCLUSIVE\n${top(incl, 40)}\n\nSELF\n${top(selfF, 25)}\n`);
  // An average over every frame hides one long frame (#1799), so each long task is taken apart on its own: every unbroken run of samples
  // with no idle in it that lasts over 30 ms, with the functions most of its time was under, the game's own and three.js's alike.
  const idle = new Set(prof.nodes.filter((n) => n.callFrame.functionName === '(idle)').map((n) => n.id));
  const tasks = [];
  let task = null;
  let at = 0;
  prof.samples.forEach((id, i) => {
    at += prof.timeDeltas[i] ?? 0;
    if (idle.has(id)) {
      if (task && task.us > 30000) tasks.push(task);
      task = null;
      return;
    }
    task ??= { at, us: 0, under: new Map() };
    const t = prof.timeDeltas[i + 1] ?? 0;
    task.us += t;
    const seen = new Set();
    for (let cur = id; cur != null; cur = parent.get(cur)) {
      const n = byId.get(cur);
      const k = key(n);
      if (!seen.has(k) && n.callFrame.url) task.under.set(k, (task.under.get(k) ?? 0) + t), seen.add(k);
    }
  });
  if (task && task.us > 30000) tasks.push(task); // one still running when the profile stopped
  for (const t of tasks) {
    const rows = [...t.under].filter(([k]) => !/^\(anon\)|^(frame|run|onAnimationFrame) /.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 12);
    console.error(`perf: long task of ${(t.us / 1000).toFixed(0)} ms at ${(t.at / 1e6).toFixed(1)} s\n${rows.map(([k, us]) => `${(us / 1000).toFixed(1).padStart(7)} ms  ${k}`).join('\n')}\n`);
  }
}
