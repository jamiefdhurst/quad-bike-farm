// The look bench's shots (#2155): one piece built alone on bench.html (src/debug/bench.ts), on a patch of grass under the game's own sky and sun,
// with nothing else of the game loaded, shot from four sides and close up as tools/shot.mjs frames a piece (src/debug/benchViews.ts), into
// .scratch/shots/<folder>/ with a contact sheet. Seconds, where shot.mjs loads the whole farm first: use it for every round of a look, and
// shot.mjs once at the end, in place (.claude/rules/looks.md, "Checking the look"). Run it under the time limit:
//
//   node tools/limit.mjs 5 node tools/bench.mjs --piece henHouse
//   node tools/limit.mjs 5 node tools/bench.mjs --piece biscuitTin --pose open --crop 520,300,200,160 --out 2155-tin
//
//   --piece <name>        a name src/debug/benchLookup.ts takes: the shared list's (src/debug/benchPieces.ts), a kit piece's (`<piece>:<kind>`
//                         for one of its kinds), or a vehicle's id
//   --pose <name>         one of the piece's BENCH_POSES
//   --time <hour>         the clock (default 13); --weather <kind> (default sunny), a kind from src/world/weather.ts
//   --out <folder>        the folder under .scratch/shots/ (default: the piece's name)
//   --crop [<shot>:]x,y,w,h   a crop of a shot at full size, pixel for pixel (the close-up unless a shot is named: north, east, south, west);
//                         give it as often as you like
//   --url <address>       use a dev server that is already running (else this starts its own, from this checkout)
//   --soft                software GL (swiftshader), slow but needs no GPU; the default is the GPU
//
// The page open by hand (http://localhost:5173/bench.html?piece=henHouse) turns with the mouse, and rebuilds the piece in place on an edit.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { CHROME_ARGS, chromePath } from './frameBudgetRun.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE_TIMEOUT_MS = 60000; // the page loading and the piece built: seconds on the bench, so a minute is a hang
const VIEW = { width: 1100, height: 700 }; // as tools/shot.mjs's

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const all = (name) => args.flatMap((a, i) => (a === `--${name}` && args[i + 1] ? [args[i + 1]] : []));
const PIECE = opt('piece');
if (!PIECE) {
  console.error('bench: say which piece with --piece <name>. See the top of tools/bench.mjs.');
  process.exit(2);
}
const crops = all('crop').map((c) => {
  const m = /^(?:(\w+):)?(\d+),(\d+),(\d+),(\d+)$/.exec(c);
  if (!m) {
    console.error(`bench: --crop "${c}" is not [<shot>:]x,y,w,h in pixels`);
    process.exit(2);
  }
  const [x, y, width, height] = m.slice(2).map(Number);
  return { shot: m[1] ?? 'closeup', clip: { x, y, width, height } };
});
const OUT = opt('out', PIECE.replace(/[^\w.-]+/g, '_'));
const dir = join(ROOT, '.scratch', 'shots', OUT);
const query = new URLSearchParams({ piece: PIECE, time: opt('time', '13'), weather: opt('weather', 'sunny') });
if (opt('pose')) query.set('pose', opt('pose'));

const executablePath = chromePath();
if (!executablePath) {
  console.error('bench: no Chrome found. Set CHROME_PATH.');
  process.exit(2);
}

let server = null;
let browser = null;
let failed = false;
try {
  let base = opt('url');
  if (!base) {
    // Its own cache of pre-bundled dependencies, found from the bench page alone: what the game's server pre-bundles is left alone, and a cold
    // start bundles only what the bench needs.
    server = await createServer({
      root: ROOT, cacheDir: join(ROOT, '.vite', 'bench'), optimizeDeps: { entries: ['bench.html'] }, server: { port: 0, strictPort: false }, logLevel: 'error',
    });
    await server.listen();
    base = server.resolvedUrls.local[0];
  }
  browser = await puppeteer.launch({
    executablePath,
    headless: 'new',
    protocolTimeout: PAGE_TIMEOUT_MS,
    args: args.includes('--soft') ? CHROME_ARGS : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  await page.setViewport(VIEW);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
  await page.goto(`${base.replace(/\/?$/, '/')}bench.html?${query}`, { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
  await page.waitForFunction(() => window.bench && (window.bench.ready || window.bench.error), { timeout: PAGE_TIMEOUT_MS, polling: 100 });
  const said = await page.evaluate(() => ({ error: window.bench.error, labels: window.bench.views.map((v) => v.label) }));
  if (said.error) throw new Error(said.error);

  mkdirSync(dir, { recursive: true });
  const shots = [];
  const show = (i) => page.evaluate((n) => window.bench.show(n), i);
  for (const [i, label] of said.labels.entries()) {
    await show(i);
    const file = join(dir, `${label}.png`);
    await page.screenshot({ path: file });
    shots.push({ label, file });
  }
  for (const c of crops) {
    const i = said.labels.findIndex((l) => l.startsWith(c.shot));
    if (i < 0) throw new Error(`--crop names a shot there isn't: "${c.shot}" (there are ${said.labels.join(', ')})`);
    await show(i);
    const { x, y, width, height } = c.clip;
    const file = join(dir, `crop-${said.labels[i]}-${x}-${y}-${width}-${height}.png`);
    await page.screenshot({ path: file, clip: c.clip });
    shots.push({ label: `crop of ${said.labels[i]} at ${x},${y}`, file });
  }

  // The contact sheet: every shot in a grid, to find which to open at full size.
  const sheet = await browser.newPage();
  await sheet.setViewport({ width: 1500, height: 900 });
  const cell = (s) => `<figure><img src="data:image/png;base64,${readFileSync(s.file).toString('base64')}"><figcaption>${s.label}</figcaption></figure>`;
  await sheet.setContent(
    `<style>body{margin:0;background:#222;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:6px}figure{margin:0}img{width:100%;display:block}figcaption{padding:2px 4px}</style>${shots.map(cell).join('')}`,
  );
  const contact = join(dir, 'contact-sheet.png');
  await sheet.screenshot({ path: contact, fullPage: true });

  const seconds = (performance.now() / 1000).toFixed(1);
  console.log(`bench: ${PIECE}${opt('pose') ? ` (${opt('pose')})` : ''}, ${said.labels.length} shots${crops.length ? ` and ${crops.length} crops` : ''} and a contact sheet in ${dir}`);
  for (const s of shots) console.log(`  ${s.file}`);
  console.log(`  ${contact}`);
  if (problems.length) console.log(`page errors seen:\n  ${problems.join('\n  ')}`);
  console.log(`bench: ${seconds} s from the start of this run`);
} catch (e) {
  failed = true;
  console.error(`bench: ${e.message}`);
} finally {
  await browser?.close();
  await server?.close();
}
process.exit(failed ? 1 : 0);
