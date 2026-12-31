// A smoke test: run the real game in headless Chrome and fail if it throws. `npm run smoke` locally; CI runs it in the Smoke job, which the Test check waits for (#262, #284).
// Unit tests never build game.ts, so a frame that throws (#260) is invisible to them. This clears the "Click to play" overlay so frames run,
// plays one farm through a few phases (weather and time changed in the page, so the game loads once), and fails on a page error, a console.error, a feature the frame guard caught (core/featureGuard.ts),
// a girl or vehicle with a NaN position, a girl stood or walking more than 0.6 m off the ground, or a vehicle more than 2 m under it,
// or a spot on the farm over its frame budget (draw calls and triangles; tools/frameBudget.mjs).
// The girls and the sound are made to run, as neither happens on its own in a run this short (#764): the girls are still riding the trailer when it ends unless
// they are got down, so each is asked to choose something and it fails if she doesn't; the audio runs live and silent, not muted, with a radio on within earshot,
// and it fails if the audio context isn't running or the radio's live path didn't run. An audio context's own error (the device or the renderer
// failing) fails it with a line saying what the run was doing then and whether the context was running again by the end (tools/smokeSound.mjs, #2015),
// and on a Mac whether macOS's audio server failed before it, which is the device and not the game (#2192).
// Then it does what a player and the girls can do (#767, tools/smokeActions.mjs): every girl action for each girl who can do it, every vehicle verb on every
// vehicle, E on every prompt that offers an action (stood beside it, held ones held), a ride on every vehicle, and every scene. Each is read from the game's own
// list, so a new one is covered with nothing added, and a throw in any of them fails the run naming it. What would end the run is left out, in one list each at
// the top of smokeActions.mjs. It also fails if a list comes back empty.
// And it counts what is built in a frame of play (tools/builtInPlay.mjs, #1787): every geometry, material, texture, render target and shader
// program made once the game has finished what it does after Ready, named by the first of the game's own functions that made it, and fails on a
// maker not on the list there, or one on it that built nothing. Like the coverage, it needs the dev server for names (SMOKE_DEV=1).
// And sat still in the car at the start, mirrors on, it fails on any material whose program three.js works out again frame after frame
// (tools/programWork.mjs, #1784): a frame where nothing changes should do none of that.
// And it measures how much of the code that reached (tools/smokeCoverage.mjs): the share of game.ts, of each host file and of all of src, against a floor for each
// in that file. Chrome's coverage needs a file per module, so this needs the dev server (SMOKE_DEV=1, which CI sets); on the build it says so and skips it.
// A share under its floor fails the run and says which, and off GitHub so does one with less than a point of room over it (#2011). To raise a floor, run the Smoke play job a few times, read the shares in its summary and set it 2 points
// under the lowest. A new host file needs a line there (a test fails until it has one).
//
// It uses the built game in dist/ if there is one (?smoke exposes window.game in a build), else the dev server (SMOKE_DEV=1 forces that).
// Drawing is skipped (the GL draw calls do nothing): on software GL the first frame alone took half a minute, and drawing finds nothing the update doesn't.
//
//   npm run smoke                  SMOKE_SECONDS=10 npm run smoke   shorter phases
//   SMOKE_CPU_THROTTLE=6 npm run smoke   the CPU slowed six times, as a starved machine is: every wait counts game time (#770), so this passes
//   CHROME_PATH=/path/to/chrome    to use a particular Chrome (else a system Chrome is looked for)
//   SMOKE_GL=software              draw in software as CI does; on a Mac outside CI it draws on the GPU (#2066), and the first line names what drew it
//   SMOKE_PART=load                only load, measure the frame budget, run the phases and load the seed again to compare what it dealt (CI's Smoke load job, on the build)
//   SMOKE_PART=play                only load, make the girls and sound run, do every action, ride and scene, and measure what that reached (CI's Smoke play job, SMOKE_DEV=1)
//   SMOKE_SCENES=girlbench         the play part with only those scenes (by commas) after the girls and sound are made to run, and no reach measured (#2128)
//   SMOKE_HANDJOBS=1               with SMOKE_SCENES, the jobs by hand at the bench and in the yard after them (#2207)
// With no SMOKE_PART it runs both parts in one load, as before the split (#1182). Each part fails on the same errors, so neither job is blind to a fault.
import { existsSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { createServer, preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { BUDGET_FARM, MEASURE_ARGS, check, measureInPage } from './frameBudget.mjs';
import { LOAD_TIMEOUT_MS, PROTOCOL_TIMEOUT_MS, chromePath, glSaid, loadStepLines, recordLoadSteps, rendererOf, smokeGL, stubDraws, waitForReady } from './frameBudgetRun.mjs';
import { ACTION_WAIT_MS, GIRL_ACTIONS_LEFT_OUT, HUNG_FACTOR, HUNG_FLAT_S, PROMPTS_LEFT_OUT, RIDES_LEFT_OUT, RIDE_KEYS, RIDE_MIN_M, RIDE_MS, VERB_WAIT_MS, VEHICLE_VERBS_LEFT_OUT, doGirlActions, deliverEach, collectEach, spawnEach, doVehicleVerbs, installGameClock, pressPrompts, rideEach, runEveryScene, postCall, handJobsStartStop } from './smokeActions.mjs';
import { bytesByFile, checkShares, closeToFloor, neverCalled, sharesOf, summaryMarkdown } from './smokeCoverage.mjs';
import { STILL_FRAMES, checkProgramWork, installProgramCounter } from './programWork.mjs';
import { KINDS, builtSummary, checkBuilt, installBuildCounter, readBuilt, seedRandom, startCounting } from './builtInPlay.mjs';
import { dealtDifferences, dealtHoles, dealtLine, dealtSummary } from './smokeDealt.mjs';
import { installPlacedWatch, placedLines } from './smokePlaced.mjs';
import { deviceFailuresFor, forgetBrowserLines, installSoundWatch, readSoundWatch, soundErrorLines, soundRecovered } from './smokeSound.mjs';

const SECONDS = Number(process.env.SMOKE_SECONDS || 20);
const MADE_TO_RUN_SECONDS = 60; // how long, in the game's time, the girls have to choose and the radio to be heard; only a failure waits this long (#770)
// One load (about 20 s here, minutes on a CI runner), then phases: sunny at the real clock, then snow with the clock fast so the evening comes in.
const QUERY = process.env.SMOKE_QUERY ?? BUDGET_FARM; // SMOKE_QUERY tries another set-up, e.g. a season
const PHASES = [
  { name: 'sunny', weather: 'sunny', clockRate: 1, seconds: SECONDS / 2 },
  { name: 'snow, fast clock into dusk', weather: 'snow', clockRate: 600, seconds: SECONDS / 2 },
];

// Which part to run (#1182): CI runs the two side by side, as two jobs, so the check takes the time of the longer rather than of both.
const PART = process.env.SMOKE_PART || '';
if (!['', 'load', 'play'].includes(PART)) {
  console.error(`smoke: SMOKE_PART is "${PART}": it takes load, play or nothing (both).`);
  process.exit(2);
}
const LOADS = PART !== 'play'; // the frame budget and the weather phases
const PLAYS = PART !== 'load'; // the girls and sound made to run, every action, ride and scene, and what the run reached
// SMOKE_SCENES=girlbench (or a list, by commas): the play part runs only those scenes, straight after the girls and the sound are made to run (#2128),
// so what one scene builds in play shows every time, not only on a run where nothing before it happened to build it first. What the run reached
// and the known makers that built nothing are not held to it, as most of the run is left out.
const ONLY_SCENES = (process.env.SMOKE_SCENES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
// SMOKE_HANDJOBS=1 with SMOKE_SCENES: the jobs by hand at the bench and in the yard after those scenes, as the whole run has them after every scene (#2207).
const HAND_JOBS_AFTER = process.env.SMOKE_HANDJOBS === '1';
if (ONLY_SCENES.length && !PLAYS) {
  console.error('smoke: SMOKE_SCENES runs scenes, which only the play part does: leave SMOKE_PART unset or make it play.');
  process.exit(2);
}

// On the Mac's GPU outside CI, about 20 s quicker a load; in software in CI, off a Mac or with SMOKE_GL=software, as a runner with no GPU must (#2066).
const GL = smokeGL();
if (GL.error) {
  console.error(`smoke: ${GL.error}.`);
  process.exit(2);
}

const executablePath = chromePath();
if (!executablePath) {
  console.error('smoke: no Chrome found. Set CHROME_PATH.');
  process.exit(2);
}

// The built game when there is one (CI builds first): one bundle loads far faster than hundreds of modules transformed on request.
// SMOKE_DEV=1 forces the dev server, which sees source edits without a build.
const built = existsSync('dist/index.html') && !process.env.SMOKE_DEV;
let server;
if (built) server = await preview({ preview: { port: 0, strictPort: false }, logLevel: 'error' });
else {
  server = await createServer({ server: { port: 0, strictPort: false }, logLevel: 'error' });
  await server.listen();
}
const base = server.resolvedUrls.local[0];
let closing = false; // set as the run closes Chrome itself, so only a Chrome that went away unasked is reported
const browser = await puppeteer.launch({
  protocolTimeout: PROTOCOL_TIMEOUT_MS,
  executablePath,
  headless: 'new',
  args: [...GL.args, '--mute-audio'], // whatever the game plays, nothing comes out
});

const drawn = glSaid(GL, await rendererOf(browser));
console.log(`smoke: ${await browser.version()}, ${drawn.text}, ${cpus().length} cpus, ${Math.round(totalmem() / 1e9)} GB, node ${process.version}`);
if (drawn.fault) {
  console.error(`smoke failed: ${drawn.fault}`);
  await browser.close();
  await (server.close?.() ?? server.httpServer.close());
  process.exit(1);
}
const problems = [];
async function run() {
  const t0 = Date.now();
  const seen = new Map();
  const note = (k) => seen.set(k, (seen.get(k) || 0) + 1);
  // The sound's own errors fail the run, but on GitHub, which has no sound card, one the sound came back from is only said (smokeSound.mjs).
  const noteSound = (sound, lines) => {
    if (!soundRecovered(sound, process.env.CI)) return lines.forEach(note);
    forgetBrowserLines(seen, sound.errors.length);
    for (const l of lines) console.log(`warning, not a failure: ${l}`);
  };
  const page = await browser.newPage();
  await page.setViewport({ width: 320, height: 200 });
  page.on('pageerror', (e) => note(`page error: ${e.message} @ ${(e.stack || '').split('\n').slice(1, 3).join(' | ').trim()}`));
  page.on('console', (m) => {
    if (m.type() === 'error') note(`console.error: ${m.text().slice(0, 300)}`);
    // Let go before it had finished, play builds what is left, and the check on that fails naming things that are not at fault (#1950).
    else if (m.text().startsWith('The start card let you play')) console.log(`smoke: ${m.text()}`);
  });
  // A tab that dies ends the run with only "Target closed", so say at once that it crashed and what Chrome gave as the reason (#1766).
  page.on('error', (e) => console.error(`smoke: the page crashed: ${e.message}`));
  browser.on('disconnected', () => { if (!closing) console.error('smoke: Chrome went away before the run was done'); });
  if (process.env.SMOKE_CPU_THROTTLE) await (await page.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SMOKE_CPU_THROTTLE) }); // a starved machine (#770)
  await page.evaluateOnNewDocument(stubDraws);
  await page.evaluateOnNewDocument(recordLoadSteps);
  await page.evaluateOnNewDocument(installSoundWatch); // the sound's own errors, with what the run was doing (smokeSound.mjs, #2015)
  const counts = !built && PLAYS; // what is built in play needs readable names (builtInPlay.mjs)
  if (counts) {
    await page.evaluateOnNewDocument(seedRandom, 1787); // the same things built from run to run, as near as the timing lets it be (builtInPlay.mjs)
    await page.evaluateOnNewDocument(installBuildCounter, KINDS);
  }
  // What the run reaches, per file (smokeCoverage.mjs). Whole functions, not blocks: block coverage doubled the world's build on the dev server (#1212).
  if (!built && PLAYS && !ONLY_SCENES.length) await page.coverage.startJSCoverage({ resetOnNavigation: false, useBlockCoverage: false });
  await page.goto(`${base}?smoke&${QUERY}`, { waitUntil: 'load' });
  try {
    await waitForReady(page);
  } catch (err) {
    // The error says what was missing and where the load had got to, so a slow runner is told from a game that threw while starting.
    if (seen.size) console.log(`smoke: seen while loading: ${[...seen.keys()].join(' // ')}`);
    throw err;
  }
  const loaded = Date.now();
  const dealt = LOADS ? await page.evaluate(dealtSummary) : null; // what the seed dealt, before any play, for a second load to match (#1893)
  console.log(`loading steps (seconds from the page's start):\n${(await loadStepLines(page)).join('\n')}`);
  await page.evaluate(() => {
    const o = document.getElementById('overlay');
    o.classList.add('hidden');
    o.style.display = 'none';
    // Live and silent, not `muted`: muted sends the sound's code down its quiet path, where a fault in it can't show (#764).
    game.audioHub.params.masterVolume = 0;
    game.audioHub.unlock();
  });
  await page.evaluate(installGameClock, { factor: HUNG_FACTOR, flat: HUNG_FLAT_S }); // every wait below counts the game's time, not real seconds (#770)
  await page.evaluate(() => (window.smokeDoing = 'the first frames after Ready'));
  if (LOADS) await checkStill(page, note);
  if (LOADS) await page.evaluate(() => (window.smokeDoing = 'the frame budget'));
  if (LOADS) await measureBudget(page, note);
  else {
    // The first frames after Ready prepare every shader in view, which on a slow runner's software GL took over 45 s (#1182): with both parts the
    // budget's renders pay for it, but on its own the play part met it in its first 0.25 s wait and called the page hung. So it waits for the
    // first game second here, with the load's own limit.
    const started = Date.now();
    await page.evaluate((limit) => smokeWait(1, undefined, limit), LOAD_TIMEOUT_MS / 1000);
    console.log(`first game second in ${Math.round((Date.now() - started) / 1000)} s`);
  }
  if (counts) await page.evaluate(startCounting);
  if (PLAYS) await play(page, note);
  let builtRows = '';
  if (counts) {
    const b = checkBuilt(await page.evaluate(readBuilt));
    builtRows = builtSummary(b);
    console.log(`built in play: ${b.total} things in ${b.frames} frames${b.makers.length ? `\n${b.makers.map((m) => `  ${m.issue ? `#${m.issue}` : 'NEW  '} ${m.maker}: ${m.kinds}, in ${m.frames} frames`).join('\n')}` : ''}`);
    for (const f of [...b.failures, ...(ONLY_SCENES.length ? [] : b.stale)]) note(f); // a few scenes alone can't show a known maker is stale
  } else if (PLAYS) console.log('built in play: not counted (it needs the dev server: SMOKE_DEV=1)');
  if (PLAYS) {
    // What the traffic's `spares` is set from (#1827): the most of each body out at once over the run, and any copy made in play.
    const spares = await page.evaluate(() => { const v = window.game?.trafficHost?.view; return v ? { line: v.describeSpares(), most: v.mostOut() } : null; });
    console.log(`the lane's spares: ${spares ? `${spares.line}\n  most out at once: ${spares.most.map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}` : 'no traffic'}`);
  }
  if (LOADS) await runPhases(page, note);
  else {
    // The phases run in the other job, so look once at where everyone is after the rides: a vehicle left under the ground is caught here too.
    await page.evaluate(() => (window.smokeDoing = 'the last look at where everyone is'));
    await page.evaluate(() => smokeWait(2));
    for (const o of await page.evaluate(oddPositions)) note(`odd: ${o}`);
  }
  const sound = await page.evaluate(readSoundWatch);
  // On a Mac, the audio server's own failures since the page began to load say when it was the device (smokeSound.mjs, #2192); read only after an error.
  const device = deviceFailuresFor(sound);
  noteSound(sound, soundErrorLines(sound, device)); // as well as the browser's own console.error, never instead
  const guarded = await page.evaluate(() => game.guard.summary());
  for (const g of guarded) note(`feature ${g.name} threw ${g.count}x: ${g.message}`);
  const ran = await page.evaluate(() => game.firstFrameDone === true);
  if (!ran) note('no frame ever finished');
  if (!PLAYS) console.log('reached: not measured (the play part measures it)');
  else if (ONLY_SCENES.length) console.log(`reached: not measured (SMOKE_SCENES runs only ${ONLY_SCENES.join(', ')})`);
  else if (!built) {
    const entries = await page.coverage.stopJSCoverage();
    const { rows, failures } = checkShares(sharesOf(bytesByFile(entries)));
    const close = closeToFloor(rows, (path) => neverCalled(entries, path));
    writeFileSync(process.env.SMOKE_COVERAGE_OUT ?? 'smoke-coverage.md', `${summaryMarkdown(rows)}\n\n${close.map((l) => `- ${l}\n`).join('')}\n${builtRows}\n`); // the play job's summary prints it
    console.log(`what the run reached, against each floor (tools/smokeCoverage.mjs):\n${rows.map((r) => `  ${r.label.padEnd(32)} ${r.share.toFixed(1).padStart(5)}%  floor ${r.floor ?? 'none'}%`).join('\n')}`);
    for (const f of failures) note(`reach: ${f}`);
    for (const r of rows) if (r.share < r.floor && r.name !== 'all') console.log(`never called in ${r.label}, in points: ${neverCalled(entries, r.name).map((f) => `${f.name} (${f.share.toFixed(1)})`).join(', ')}`);
    // Here it fails, so the change that uses up the room adds the step; on GitHub, where the same files read up and down, only the floor does (#2011).
    for (const l of close) process.env.CI ? console.log(`close to its floor: ${l}`) : note(`reach: ${l}`);
  } else console.log('reached: not measured (it needs the dev server: SMOKE_DEV=1)');
  await page.close();
  if (dealt) await loadAgain(dealt, note, noteSound);
  const bad = [...seen].map(([k, n]) => `${n}x ${k}`);
  const did = [LOADS && 'the frame budget', PLAYS && 'every action, ride and scene', LOADS && PHASES.map((p) => p.name).join(', then '), LOADS && 'the seed loaded again'].filter(Boolean).join('; ');
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${PART || 'both parts'}: ${did} (loaded in ${Math.round((loaded - t0) / 1000)} s, ${Math.round((Date.now() - loaded) / 1000)} s played)${bad.length ? '\n  ' + bad.join('\n  ') : ''}`);
  if (bad.length) problems.push('smoke');
}

// The same farm loaded again in a browser of its own, so nothing saved carries over, must deal what the first load did (#1893): the
// fleet and where each was parked, the date and the weather, the girls' clothes and what each has in mind. Only to Ready, before any play.
async function loadAgain(first, note, noteSound) {
  for (const h of dealtHoles(first)) note(`what the seed dealt can't be compared: ${h}`);
  // The first load's own seed, so a SMOKE_QUERY with none (which makes a new seed each load) compares the same farm.
  const query = new URLSearchParams(QUERY);
  query.set('seed', String(first.seeds.day));
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await page.setViewport({ width: 320, height: 200 });
    page.on('pageerror', (e) => note(`page error on the second load: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && note(`console.error on the second load: ${m.text().slice(0, 300)}`));
    page.on('error', (e) => console.error(`smoke: the second load's page crashed: ${e.message}`));
    if (process.env.SMOKE_CPU_THROTTLE) await (await page.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SMOKE_CPU_THROTTLE) });
    await page.evaluateOnNewDocument(stubDraws);
    await page.evaluateOnNewDocument(recordLoadSteps);
    await page.evaluateOnNewDocument(installSoundWatch);
    const began = Date.now();
    await page.goto(`${base}?smoke&${query}`, { waitUntil: 'load' });
    await waitForReady(page);
    const diffs = dealtDifferences(first, await page.evaluate(dealtSummary));
    console.log(`one seed loaded twice (${dealtLine(first)}): ${diffs.length ? `${diffs.length} dealt differently` : 'dealt the same'}, the second load in ${Math.round((Date.now() - began) / 1000)} s`);
    for (const d of diffs) note(`dealt differently on a second load of the seed: ${d}`);
    const sound = await page.evaluate(readSoundWatch);
    const device = deviceFailuresFor(sound);
    noteSound(sound, soundErrorLines(sound, device).map((l) => `${l}, on the second load`));
  } finally {
    await context.close();
  }
}

// Sat in the car at the spawn, mirrors on, nothing changing: no material's program worked out again on frame after frame (#1784, programWork.mjs).
async function checkStill(page, note) {
  await page.evaluate(() => smokeWait(1)); // the first frames after Ready prepare the shaders in view
  if (!(await page.evaluate(installProgramCounter))) return note('program work: the counter could not be installed');
  const r = await page.evaluate(async (frames) => {
    window.__programWork.start();
    for (let i = 0; i < frames; i++) await new Promise((ok) => requestAnimationFrame(ok));
    return { ...window.__programWork.stop(), riding: game.player.isRiding, mirrors: game.mirrorParams.enabled };
  }, STILL_FRAMES);
  const { perFrame, failures } = checkProgramWork(r);
  console.log(`program work sat still in the car (mirrors ${r.mirrors ? 'on' : 'off'}): ${perFrame.toFixed(2)} a frame over ${r.frames} frames`);
  if (!r.riding) note('program work: not sat in the car at the start, so the still scene was not the one meant');
  for (const f of failures) note(f);
}

// The frame's budget, from fixed spots on the farm while it is still sunny at the start (tools/frameBudget.mjs); the numbers go to a file for the job summary.
async function measureBudget(page, note) {
  const measured = await page.evaluate(measureInPage, MEASURE_ARGS);
  if (measured.error) note(`budget: ${measured.error}`);
  else {
    const { rows, failures, missing } = check(measured.spots);
    writeFileSync(process.env.SMOKE_BUDGET_OUT ?? 'budget-pr.json', JSON.stringify(measured.spots, null, 1));
    for (const f of failures) note(`over budget: ${f}`);
    for (const m of missing) note(`budget: ${m} not measured (${measured.notes.join(', ') || 'no reason given'})`);
    console.log(rows.map((r) => `  ${r.spot.padEnd(8)} ${String(Math.round(r.calls)).padStart(5)} calls ${(r.triangles / 1e6).toFixed(2)}M triangles${r.over.length ? (r.known ? '  over (known overrun)' : r.within ? '  over, within the noise' : '  OVER') : ''}`).join('\n'));
  }
}

// The girls choose and a radio plays, then everything a player and the girls can do; then the girls are got down, for the phases if they follow.
async function play(page, note) {
  // What last placed each vehicle, in which step and what it was put down on or in, for a failure that finds one moving where it was put (#2207).
  await page.evaluate(installPlacedWatch);
  const madeToRun = await page.evaluate(async (limit) => {
    const g = game;
    window.smokeDoing = 'the girls made to choose and the radio played';
    const you = g.camera.position;
    const set = g.radioUnits().map((u) => ({ u, d: u.quad.position.distanceTo(you) })).sort((a, b) => a.d - b.d)[0].u;
    g.console.host.vehicleVerb(set.spec.id, 'start');
    set.quad.radio.set(true);
    const at = set.quad.position;
    g.player.moveTo({ x: at.x + 3, y: g.world.groundHeightAt(at.x + 3, at.z) + 0.5, z: at.z });
    for (const c of g.companions) {
      c.mind.last = null;
      g.settleGirl(c); // down off the trailer, and stood about
      c.settled.left = 0.1; // for no time at all: settling holds her own mind off
      // Wanting something, or she weighs her offers and takes none while nothing scores over her bar, which a quiet minute may not: the check is that the
      // choosing runs and what she takes is taken, not that the farm gives her a reason.
      for (const k of Object.keys(c.needs)) if (typeof c.needs[k] === 'number') c.needs[k] = 1;
    }
    const t0 = smokeGameTime();
    const heard = () => g.radioAudio.chains.has(set.spec.id);
    const waiting = () => g.companions.filter((c) => !c.mind.last);
    let hung = null;
    try {
      // In game time: a slow machine takes longer to get there but gets there. Only the real-time limit in smokeWait ends it early.
      while (smokeGameTime() - t0 < limit && (waiting().length || !heard())) {
        for (const c of waiting()) {
          c.mind.thinkIn = 0;
          // Stood by the radio's vehicle with a trailer on it, a girl climbs back on, as the game has her do (not a slow machine, which game time covers):
          // down again every 5 game seconds she is found on it.
          // On her way back to it counts too: round two parked vehicles that walk took 35 s of her 60 on a slow machine (#1950).
          const aboard = c.fsm.name === 'onTrailer' || (c.fsm.name === 'walking' && c.fsm.data?.goal === 'board');
          if (aboard && Math.floor((smokeGameTime() - t0) / 5) > (c.smokeSettledAt ?? -1)) {
            c.smokeSettledAt = Math.floor((smokeGameTime() - t0) / 5);
            g.settleGirl(c);
            c.settled.left = 0.1;
          }
        }
        await smokeWait(0.25);
      }
    } catch (e) {
      hung = e.message;
    }
    return {
      seconds: Math.round(smokeGameTime() - t0),
      hung,
      audio: g.audioHub.ctx?.state ?? 'no audio context',
      radio: heard() ? set.spec.id : null,
      girls: g.companions.map((c) => ({ name: c.name, chose: c.mind.last?.key ?? null, state: c.fsm.name, goal: c.fsm.data?.goal, waiting: c.mind.waiting })),
    };
  }, MADE_TO_RUN_SECONDS);
  console.log(`made to run in ${madeToRun.seconds} s of game time: audio ${madeToRun.audio}, radio ${madeToRun.radio ?? 'not heard'}, ${madeToRun.girls.map((c) => `${c.name} chose ${c.chose}`).join(', ')}`);
  if (madeToRun.hung) note(`made to run: ${madeToRun.hung}`);
  if (madeToRun.audio !== 'running') note(`audio context is ${madeToRun.audio}, so the sound's code did not run`);
  if (!madeToRun.radio) note(`no radio was heard in ${MADE_TO_RUN_SECONDS} s of game time, so the radio's live path did not run`);
  for (const c of madeToRun.girls) if (!c.chose) note(`${c.name} chose nothing in ${MADE_TO_RUN_SECONDS} s of game time (${c.state}${c.goal ? ` to ${c.goal}` : ''}${c.waiting ? `, ${c.waiting}` : ''})`);
  // Then everything a player and the girls can do, each read from the game's own list (tools/smokeActions.mjs).
  const handJobs = ['jobs by hand started and stopped', handJobsStartStop, { wait: ACTION_WAIT_MS }]; // at the bench and in the yard, as each starts and ends (#2185)
  const stages = ONLY_SCENES.length ? [['scenes', runEveryScene, { wait: ACTION_WAIT_MS, only: ONLY_SCENES }], ...(HAND_JOBS_AFTER ? [handJobs] : [])] : [
    ['girl actions', doGirlActions, { wait: ACTION_WAIT_MS, leftOut: GIRL_ACTIONS_LEFT_OUT, vehicle: 'farm300' }],
    ['deliveries', deliverEach, { wait: ACTION_WAIT_MS }], // first, so the vehicles it brings are used by what follows (#1347)
    ['collections', collectEach, { wait: ACTION_WAIT_MS }], // then one of them taken away again, so what follows runs over the fleet without it (#1348)
    ['spawns', spawnEach, { wait: ACTION_WAIT_MS }], // one put on the farm in each condition by the console's spawn, and taken off again (#2006)
    ['vehicle verbs', doVehicleVerbs, { wait: VERB_WAIT_MS, leftOut: VEHICLE_VERBS_LEFT_OUT }],
    ['prompts', pressPrompts, { wait: VERB_WAIT_MS, leftOut: PROMPTS_LEFT_OUT.map((p) => p.name) }],
    ['rides', rideEach, { ms: RIDE_MS, keys: RIDE_KEYS, minMetres: RIDE_MIN_M, leftOut: RIDES_LEFT_OUT.map((r) => r.name) }], // each must move its vehicle (#1990)
    ['scenes', runEveryScene, { wait: ACTION_WAIT_MS }],
    handJobs,
    ['the post\'s call', postCall, { wait: ACTION_WAIT_MS }], // Bev's word at the barn door, which no short run reaches by chance (#122)
  ];
  for (const [name, fn, arg] of stages) {
    const started = Date.now();
    await page.evaluate((n) => (window.smokeDoing = n), name); // each stage names its own steps more closely as it goes (smokeActions.mjs)
    await page.evaluate(installPlacedWatch); // again, for a vehicle delivered or spawned since
    const r = await page.evaluate(fn, arg);
    console.log(`${name}: ${r.ran} of ${r.listed} done in ${Math.round((Date.now() - started) / 1000)} s`);
    for (const ride of r.rides ?? []) console.log(`  ride ${ride.id}: moved ${ride.moved.toFixed(2)} m${ride.leftOut ? ` (not held to it: ${ride.leftOut})` : ''}`);
    for (const line of r.said ?? []) console.log(`  ${line}`);
    if (!r.listed) note(`${name}: the list came back empty, so nothing of it was tried`);
    for (const p of r.problems) note(p);
  }
  // Two vehicles put down in the same place are thrown apart, or not until something else touches them, so it is found here at its cause (#2207).
  const { warned, failed } = placedLines(await page.evaluate(() => window.smokePlacedIn ?? []));
  for (const line of warned) console.log(`  ${line}`);
  for (const line of failed) note(line);
  await page.evaluate(() => {
    for (const c of game.companions) {
      for (const k of [...c.holds.keys()]) c.release(k);
      game.settleGirl(c);
    }
  });
}

// Every girl and vehicle where it should be: a number for its position, a girl stood or walking on the ground, a vehicle not under it. Runs in the page.
function oddPositions() {
  const out = [];
  for (const c of game.companions) {
    const r = c.root;
    const wp = r.getWorldPosition(new r.position.constructor());
    const st = c.fsm.name;
    if (!Number.isFinite(wp.x + wp.y + wp.z)) out.push(`${c.character.id} NaN position in ${st}`);
    // Her bones too: a NaN look turned only her neck and head, which hid inside her skinned body until her breath came from a NaN mouth.
    const bad = [];
    r.traverse((o) => { if (o.isBone && !o.matrixWorld.elements.every(Number.isFinite)) bad.push(o.name); });
    if (bad.length) out.push(`${c.character.id} NaN bones in ${st}: ${bad.slice(0, 4).join(', ')}`);
    else if (['idle', 'walking'].includes(st) && Math.abs(wp.y - (game.world.standAt?.(wp.x, wp.z) ?? game.world.heightAt(wp.x, wp.z))) > 0.6) out.push(`${c.character.id} ${st}: off the ground`); // down in the barn's pit its floor is her ground (#329)
  }
  for (const u of game.units) {
    const q = u.quad.position;
    if (!Number.isFinite(q.x + q.y + q.z)) out.push(`${u.id} NaN position`);
    else if (q.y < game.world.heightAt(q.x, q.z) - 2) {
      const last = u.quad.smokePlaced; // set in the play part (smokePlaced.mjs)
      out.push(`${u.id} under the ground: at x ${q.x.toFixed(1)}, y ${q.y.toFixed(2)}, z ${q.z.toFixed(1)}, the ground ${game.world.heightAt(q.x, q.z).toFixed(2)}${last ? `, last placed by ${last.doing} at y ${last.y.toFixed(2)}${last.over.length ? ` overlapping ${last.over.join(' and ')}` : ''}` : ''}`);
    }
  }
  return out;
}

// The weather and the clock changed in the page, with everyone's position looked at every 2 game seconds.
async function runPhases(page, note) {
  for (const phase of PHASES) {
    await page.evaluate((ph) => {
      window.smokeDoing = `the phase ${ph.name}`;
      game.weatherHost.setKind(ph.weather);
      game.daylight.p.clockRate = ph.clockRate;
    }, phase);
    for (let t = 0; t < phase.seconds; t += 2) {
      await page.evaluate(() => smokeWait(2)); // game seconds (#770)
      for (const o of await page.evaluate(oddPositions)) note(`odd: ${o}`);
    }
  }
}

try {
  await run();
} catch (e) {
  console.error('smoke: could not run:', e.message);
  problems.push('crashed');
} finally {
  closing = true;
  await browser.close();
  await (server.close?.() ?? server.httpServer.close());
}
if (problems.length) {
  console.error(`smoke failed: ${problems.join(', ')}`);
  process.exit(1);
}
console.log('smoke passed');
process.exit(0);
