// Loads a build of the game on its own in headless Chrome and measures the frame budget's spots (tools/frameBudget.mjs). CI runs it on main's
// build to have numbers to compare a PR with; locally, `node tools/frameBudget.mjs --dist dist --out numbers.json`.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { BUDGET_FARM, MEASURE_ARGS, measureInPage } from './frameBudget.mjs';

const CHROMES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
export const chromePath = () => CHROMES.find((p) => p && existsSync(p));

/** The page's set-up shared with the smoke test: speech silenced, a fresh farm, GL draws stubbed (renderer.info still counts them). */
export const stubDraws = () => {
  speechSynthesis.speak = () => {};
  localStorage.clear();
  for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
    for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (C.prototype[f]) C.prototype[f] = function () {};
  }
};

export const CHROME_ARGS = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

/** Chrome on a Mac's own GPU, as tools/perf.mjs launches it: a load to "Ready" in about 33 s here against 54 s in software (#2066). */
export const GPU_ARGS = ['--no-sandbox', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

/** How the smoke test's Chrome draws (#2066), from the platform, `CI` and `SMOKE_GL` alone: on a Mac outside CI on its GPU, otherwise in software, as a
 * runner with no GPU must. `SMOKE_GL=software` draws as CI does on the Mac. The budget run (`measureBuild`) is always software, as CI compares with it. */
export function smokeGL(platform = process.platform, env = process.env) {
  const asked = env.SMOKE_GL ?? '';
  if (asked && asked !== 'software') return { error: `SMOKE_GL is "${asked}": it takes software or nothing` };
  if (asked) return { gl: 'software', args: CHROME_ARGS, why: 'SMOKE_GL=software' };
  if (env.CI) return { gl: 'software', args: CHROME_ARGS, why: 'in CI' };
  if (platform !== 'darwin') return { gl: 'software', args: CHROME_ARGS, why: 'not on a Mac' };
  return { gl: 'gpu', args: GPU_ARGS, why: 'on a Mac outside CI' };
}

/** What drew the page, as the page's WebGL names it (UNMASKED_RENDERER_WEBGL), against what was asked: { text, fault }. Software asked and a GPU got
 * would not be the run CI makes, so that is a fault; the GPU asked and software got is the same run as CI's, only slower, so it is only said. */
export function glSaid(choice, renderer) {
  const got = !renderer ? null : /swiftshader/i.test(renderer) ? 'software' : 'gpu';
  const name = { software: 'software', gpu: 'the GPU' };
  const text = `drawn by ${renderer || 'a renderer the page did not name'}${got && got !== choice.gl ? `, though ${name[choice.gl]} was asked for (${choice.why})` : ` (${name[choice.gl]}: ${choice.why})`}`;
  return { text, fault: choice.gl === 'software' && got === 'gpu' ? `asked for software (${choice.why}) but ${renderer} drew it, so this is not the run CI makes` : '' };
}

/** The renderer a page of this browser draws with, read in a blank page of its own: the same GPU process the game's pages use. */
export async function rendererOf(browser) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '') || null;
    });
  } finally {
    await page.close();
  }
}

/** How long a page may take to reach "Ready": one limit for the smoke test and the budget run (CI's software GL has taken 79 to 134 s, #760). */
export const LOAD_TIMEOUT_MS = 300000;

/** How long Puppeteer lets one call into the page take. Its own 180 s cut off a slow load, and a slow stage of play, under the limits meant for them (#1950). Shorter on GitHub,
 * whose smoke step is stopped at 12 minutes: a page that hangs is said to have, rather than the step ending with no reason. */
export const PROTOCOL_TIMEOUT_MS = (process.env.CI ? 8 : 30) * 60000;

/** Records the loading screen's steps with the time each first showed, in `window.__loadSteps`, so a slow load can say where it spent its time. */
export const recordLoadSteps = () => {
  const steps = (window.__loadSteps = []);
  let last = '';
  new MutationObserver(() => {
    const s = document.getElementById('overlay-status')?.textContent;
    if (s !== last) steps.push([Math.round(performance.now()) / 1000, (last = s)]);
  }).observe(document, { subtree: true, childList: true, characterData: true });
};

/** The steps seen so far as "12.3 s  Building the farm", each once (a step that counts "3/14" is shown at its first count). */
export async function loadStepLines(page) {
  const marks = await page.evaluate(() => window.__loadSteps || []).catch(() => []);
  const seen = new Set();
  const lines = [];
  for (const [t, s] of marks) {
    const step = (s || '').replace(/\s*\d+\/\d+$/, '');
    if (!step || seen.has(step)) continue;
    seen.add(step);
    lines.push(`${t.toFixed(1).padStart(6)} s  ${s}`);
  }
  return lines;
}

/** Waits for the game object, its companions and the "Ready" status. On a timeout the error names which of the three were missing and the steps' timeline. */
export async function waitForReady(page, { timeout = LOAD_TIMEOUT_MS, polling = 250 } = {}) {
  const began = Date.now();
  try {
    await page.waitForFunction(() => window.game?.companions && document.getElementById('overlay-status')?.textContent === 'Ready', { timeout, polling });
  } catch (err) {
    const got = await page.evaluate(() => ({
      game: !!window.game,
      companions: !!window.game?.companions,
      status: document.getElementById('overlay-status')?.textContent,
      href: location.href,
    })).catch(() => null);
    const missing = !got ? ['the page (gone)'] : [!got.game && 'the game object', !got.companions && 'the companions', got.status !== 'Ready' && `the Ready status (it says "${got.status}")`].filter(Boolean);
    const steps = await loadStepLines(page);
    throw new Error(`still loading after ${Math.round((Date.now() - began) / 1000)} s (${err.message}), missing: ${missing.join(', ')}${got ? ` (${got.href})` : ''}${steps.length ? `\nloading steps:\n${steps.join('\n')}` : ''}`, { cause: err });
  }
}

/** Measure the build in `dist` (the one checked out at `root`, default here): { [spot]: { calls, triangles } }. The farm is the smoke test's. */
export async function measureBuild({ dist = 'dist', root = '.', query = BUDGET_FARM } = {}) {
  const executablePath = chromePath();
  if (!executablePath) throw new Error('no Chrome found. Set CHROME_PATH.');
  const server = await preview({ root: resolve(root), build: { outDir: resolve(root, dist) }, preview: { port: 0, strictPort: false }, logLevel: 'error' });
  const browser = await puppeteer.launch({ executablePath, headless: 'new', args: CHROME_ARGS, protocolTimeout: PROTOCOL_TIMEOUT_MS });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 320, height: 200 });
    await page.evaluateOnNewDocument(stubDraws);
    await page.evaluateOnNewDocument(recordLoadSteps);
    await page.goto(`${server.resolvedUrls.local[0]}?smoke&${query}`, { waitUntil: 'load' });
    await waitForReady(page);
    await page.evaluate(() => {
      const o = document.getElementById('overlay');
      o.classList.add('hidden');
      o.style.display = 'none';
      game.audioHub.params.muted = true;
    });
    const r = await page.evaluate(measureInPage, MEASURE_ARGS);
    if (r.error) throw new Error(r.error);
    return r.spots;
  } finally {
    await browser.close();
    await (server.close?.() ?? server.httpServer.close());
  }
}
