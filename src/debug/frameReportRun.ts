// The frame report in the page (#1780): after the click past the start card (frameReportStart.ts), the frame budget's own `measureInPage` stands you at each of its
// spots in turn and times every view with everything moving as in play, as tools/perf.mjs does on Jamie's Mac; then the machine's lines and
// the text (frameReport.ts) go in a card with a button that copies it. Loaded only with `?report` in the address.
import { measureInPage } from '../../tools/frameBudget.mjs';
import { gameVersion } from '../core/gameVersion.ts';
import { seedLine, type SeededGame } from '../core/gameSeeds.ts';
import { browserName, reportArgs, reportText, type ReportMachine } from './frameReport.ts';
import type * as THREE from 'three';

/** The game as the report reads it. */
export interface ReportGame extends SeededGame {
  renderer: Pick<THREE.WebGLRenderer, 'getContext' | 'domElement'>;
  card: { readyAt: number };
}

/** What the machine is, as far as the browser says: the graphics card's name (Chrome and Edge give it, some browsers only a family or
 * nothing), the cores, the screen, the size drawn at, the browser and how long the page took to "Ready". */
export function machineInfo(g: ReportGame): ReportMachine {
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
function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** The card at the top of the screen: built once, its lines changed as the report goes. */
function card(): HTMLElement {
  let el = document.getElementById('report-card');
  if (!el) {
    el = document.createElement('div');
    el.id = 'report-card';
    el.className = 'overlay-card';
    document.body.append(el);
  }
  return el;
}

function counting(el: HTMLElement, n: number, total: number, name: string): void {
  el.replaceChildren();
  const line = document.createElement('p');
  line.textContent = `Frame report: spot ${n} of ${total} (${name})`;
  const hint = document.createElement('p');
  hint.className = 'report-hint';
  hint.textContent = 'Leave the mouse and keys alone until it is done.';
  el.append(line, hint);
}

function finished(el: HTMLElement, text: string): void {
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
export async function runFrameReport(g: ReportGame): Promise<string> {
  document.body.classList.add('reporting');
  const el = card();
  const args = reportArgs();
  const total = args.spots.length;
  let n = 0;
  counting(el, 0, total, 'getting ready');
  let text: string;
  try {
    const r = await measureInPage({ ...args, onSpot: (name: string) => counting(el, ++n, total, name) });
    if (r.spots === undefined) throw new Error(r.error);
    text = reportText({ version: await gameVersion(), date: today(), game: seedLine(g), machine: machineInfo(g), spots: r.spots, notes: r.notes });
  } catch (e) {
    text = `The frame report stopped: ${e instanceof Error ? e.message : undefined}`;
    console.error(e);
  }
  finished(el, text);
  return text;
}
