// The frame report in the page (#1780): after the click past the start card, the frame budget's own `measureInPage` stands you at each of its
// spots in turn and times every view with everything moving as in play, as tools/perf.mjs does on Jamie's Mac; then the machine's lines and
// the text (frameReport.js) go in a card with a button that copies it. Loaded only with `?report` in the address (game.js startFrameReport).
import { measureInPage } from '../../tools/frameBudget.mjs';
import { currentBuild } from '../start/sinceLast.js';
import { browserName, reportArgs, reportText } from './frameReport.js';

/* global __GIT_LOG_HASHES__ */

/** The game's version: the release's, which the build it was zipped from carries in `VERSION` beside the page (release.yml), else the
 * build's newest commit, else that it is a dev build. */
async function gameVersion() {
  try {
    const r = await fetch('VERSION', { cache: 'no-store' });
    const t = r.ok ? (await r.text()).trim() : '';
    if (/^\d+\.\d+\.\d+$/.test(t)) return `v${t}`;
  } catch {
    // not served: a build run from the checkout
  }
  const hash = currentBuild(typeof __GIT_LOG_HASHES__ === 'string' ? __GIT_LOG_HASHES__ : '');
  return hash ? `build ${hash}` : 'a dev build';
}

/** What the machine is, as far as the browser says: the graphics card's name (Chrome and Edge give it, some browsers only a family or
 * nothing), the cores, the screen, the size drawn at, the browser and how long the page took to "Ready". */
export function machineInfo(g) {
  let graphics = '';
  try {
    const gl = g.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    graphics = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  } catch {
    // left as not given
  }
  const canvas = g.renderer.domElement;
  return {
    graphics,
    cores: navigator.hardwareConcurrency,
    screen: { width: screen.width, height: screen.height, ratio: Math.round(devicePixelRatio * 100) / 100 },
    drawn: { width: canvas.width, height: canvas.height },
    browser: browserName(navigator.userAgent),
    readyS: g.card.readyAt / 1000,
  };
}

/** Today as 2026-12-12, built by hand: a locale's short date differs between browsers, and the paste is read back by this form. */
function today() {
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** The card at the top of the screen: built once, its lines changed as the report goes. */
function card() {
  let el = document.getElementById('report-card');
  if (!el) {
    el = document.createElement('div');
    el.id = 'report-card';
    el.className = 'overlay-card';
    document.body.append(el);
  }
  return el;
}

function counting(el, n, total, name) {
  el.replaceChildren();
  const line = document.createElement('p');
  line.textContent = `Frame report: spot ${n} of ${total} (${name})`;
  const hint = document.createElement('p');
  hint.className = 'report-hint';
  hint.textContent = 'Leave the mouse and keys alone until it is done.';
  el.append(line, hint);
}

function finished(el, text) {
  el.replaceChildren();
  el.classList.add('done');
  const line = document.createElement('p');
  line.textContent = 'The frame report is done.';
  const box = document.createElement('textarea');
  box.readOnly = true;
  box.value = text;
  const copy = document.createElement('button');
  copy.textContent = 'Copy the report';
  copy.addEventListener('click', async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // no clipboard from this page (an older browser, or not over https): select it and copy the old way
      box.select();
      ok = document.execCommand?.('copy') ?? false;
    }
    copy.textContent = ok ? 'Copied' : 'Select the text and copy it';
  });
  const hint = document.createElement('p');
  hint.className = 'report-hint';
  hint.textContent = 'Paste it to whoever asked for it. Load the page again without "report" in the address to play.';
  el.append(line, box, copy, hint);
}

/** Runs the report on the game `g`, past the start card; resolves with the text once the card shows it. */
export async function runFrameReport(g) {
  document.body.classList.add('reporting');
  const el = card();
  const args = reportArgs();
  const total = args.spots.length;
  let n = 0;
  counting(el, 0, total, 'getting ready');
  let text;
  try {
    const r = await measureInPage({ ...args, onSpot: (name) => counting(el, ++n, total, name) });
    if (r.error) throw new Error(r.error);
    text = reportText({ version: await gameVersion(), date: today(), machine: machineInfo(g), spots: r.spots, notes: r.notes });
  } catch (e) {
    text = `The frame report stopped: ${e.message}`;
    console.error(e);
  }
  finished(el, text);
  return text;
}
