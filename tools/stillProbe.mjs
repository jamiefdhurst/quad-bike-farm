// Which parts of a cell's roots the game changes in play (#1775): the evidence for the compiled cell's live list (src/world/cellCompiler.js).
// It loads the game as the smoke test does, notes every mesh under the roots named, then does what the smoke test's play part does (every girl action,
// delivery, verb, prompt, ride and scene: tools/smokeActions.mjs) and runs the weather into snow and the clock into the night, and prints each mesh that
// moved in the world, was shown or hidden, changed its material or geometry, or left its root, by the path of names down to it.
//
//   node tools/stillProbe.mjs                  the yard's cell (YARD_ROOTS in src/world/cellCompiler.js)
//   node tools/stillProbe.mjs --out probe.json the same, kept as JSON
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { CHROME_ARGS, chromePath, stubDraws, waitForReady } from './frameBudgetRun.mjs';
import { ACTION_WAIT_MS, GIRL_ACTIONS_LEFT_OUT, HUNG_FACTOR, HUNG_FLAT_S, PROMPTS_LEFT_OUT, RIDE_MS, VERB_WAIT_MS, VEHICLE_VERBS_LEFT_OUT, collectEach, deliverEach, doGirlActions, doVehicleVerbs, installGameClock, pressPrompts, rideEach, runEveryScene } from './smokeActions.mjs';
import { YARD_ROOTS } from '../src/world/cellCompiler.js';

const args = process.argv.slice(2);
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
const server = await createServer({ server: { port: 0, strictPort: false }, logLevel: 'error' });
await server.listen();
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: 'new', args: [...CHROME_ARGS, '--mute-audio'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 320, height: 200 });
  page.on('pageerror', (e) => console.error(`probe: page error: ${e.message}`));
  await page.evaluateOnNewDocument(stubDraws);
  await page.goto(`${server.resolvedUrls.local[0]}?smoke&seed=3&weather=sunny&time=15.5`, { waitUntil: 'load' });
  await waitForReady(page);
  await page.evaluate(() => {
    const o = document.getElementById('overlay');
    o.classList.add('hidden');
    o.style.display = 'none';
    game.audioHub.params.muted = true;
  });
  await page.evaluate(installGameClock, { factor: HUNG_FACTOR, flat: HUNG_FLAT_S });
  await page.evaluate(() => smokeWait(3));
  const noted = await page.evaluate((names) => {
    // Each mesh's world matrix, the visibility of it and of what holds it below the root (the far detail hides whole roots by distance, which the compiled
    // cell does too), its material and geometry and their attributes' versions. Layers and shadows are the far detail's and the merge's, not the game's.
    const state = (m, root) => {
      let shown = true;
      for (let o = m; o && o !== root; o = o.parent) shown &&= o.visible;
      let versions = 0;
      for (const k in m.geometry.attributes) versions += m.geometry.attributes[k].version;
      return { world: [...m.matrixWorld.elements], shown, material: m.material, geometry: m.geometry, versions, index: m.geometry.index?.version ?? 0 };
    };
    const path = (m, root) => {
      const p = [];
      for (let o = m; o && o !== root; o = o.parent) p.unshift(o.name || '·');
      return `${root.name}/${p.join('/')}`;
    };
    window.__probe = { names, state, path, seen: new Map() };
    let n = 0;
    for (const root of game.scene.children.filter((c) => names.includes(c.name))) {
      root.updateWorldMatrix(true, true);
      root.traverse((m) => {
        if (!m.isMesh || m.userData.mergedProxy) return;
        window.__probe.seen.set(m, { root, path: path(m, root), was: state(m, root) });
        n++;
      });
    }
    return n;
  }, YARD_ROOTS);
  console.error(`probe: ${noted} meshes noted under ${YARD_ROOTS.length} roots; playing...`);
  const stages = [
    ['girl actions', doGirlActions, { wait: ACTION_WAIT_MS, leftOut: GIRL_ACTIONS_LEFT_OUT, vehicle: 'farm300' }],
    ['deliveries', deliverEach, { wait: ACTION_WAIT_MS }],
    ['collections', collectEach, { wait: ACTION_WAIT_MS }],
    ['vehicle verbs', doVehicleVerbs, { wait: VERB_WAIT_MS, leftOut: VEHICLE_VERBS_LEFT_OUT }],
    ['prompts', pressPrompts, { wait: VERB_WAIT_MS, leftOut: PROMPTS_LEFT_OUT.map((p) => p.name) }],
    ['rides', rideEach, { ms: RIDE_MS }],
    ['scenes', runEveryScene, { wait: ACTION_WAIT_MS }],
  ];
  const changes = [];
  const look = (after) => page.evaluate((after) => {
    const { seen, state, names } = window.__probe;
    const found = [];
    for (const root of game.scene.children.filter((c) => names.includes(c.name))) root.updateWorldMatrix(true, true);
    for (const [m, e] of seen) {
      let root = m;
      while (root.parent && root !== e.root) root = root.parent;
      if (root !== e.root || !e.root.parent) {
        found.push({ path: e.path, why: 'left its root', after });
        seen.delete(m);
        continue;
      }
      const now = state(m, e.root);
      const why = [];
      if (now.world.some((v, i) => Math.abs(v - e.was.world[i]) > 1e-3)) why.push('moved');
      if (now.shown !== e.was.shown) why.push(now.shown ? 'shown' : 'hidden');
      if (now.material !== e.was.material) why.push('material');
      if (now.geometry !== e.was.geometry || now.versions !== e.was.versions || now.index !== e.was.index) why.push('geometry');
      if (why.length) {
        found.push({ path: e.path, why: why.join(', '), after });
        seen.delete(m);
      }
    }
    return found;
  }, after);
  for (const [name, fn, arg] of stages) {
    const r = await page.evaluate(fn, arg);
    const found = await look(name);
    changes.push(...found);
    console.error(`probe: ${name}: ${r.ran} of ${r.listed} done, ${found.length} meshes changed`);
  }
  for (const [kind, rate, hours] of [['snow', 600, 8], ['rain', 600, 8]]) {
    await page.evaluate((kind, rate) => {
      game.weatherHost.setKind(kind);
      game.daylight.p.clockRate = rate;
    }, kind, rate);
    await page.evaluate((s) => smokeWait(s), (hours * 3600) / rate);
    const found = await look(`${kind}, the clock run on ${hours} hours`);
    changes.push(...found);
    console.error(`probe: ${kind} and ${hours} hours on: ${found.length} meshes changed`);
  }
  const byWhere = new Map();
  for (const c of changes) {
    const key = `${c.path.replace(/\/[^/]*$/, '/…')}  [${c.why}] after ${c.after}`;
    byWhere.set(key, (byWhere.get(key) ?? 0) + 1);
  }
  console.log(`${changes.length} of ${noted} meshes changed in play:`);
  for (const [k, n] of [...byWhere].sort()) console.log(`  ${String(n).padStart(4)}  ${k}`);
  if (out) writeFileSync(out, JSON.stringify({ noted, changes }, null, 1));
} finally {
  await browser.close();
  await server.close();
}
process.exit(0);
