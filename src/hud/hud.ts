// DOM overlay: crosshair, interaction prompt, riding status, toasts, her captions and the
// controls help panel.

import { spreads } from '../achievements/pages.ts';
import type { Page } from '../achievements/pages.ts';
import { normalisePrompt, promptSignature } from '../interaction/prompt.ts';
import type { NormalPrompt, RawPrompt } from '../interaction/prompt.ts';
import { CONTROLS, controlsHtml } from './controls.ts';
import { KEYS_EVENT, isBindings, keyNow, keyStorage, loadBindings, relabelKbd } from '../input/keyMap.ts';
import { bindingsNow, keysIn, padNow, setBindingsNow } from '../input/keysNow.ts';
import type { Bindings } from '../input/keyMap.ts';

/** The bucket list's tally (Achievements.score) and the things learnt's (Discoveries). */
interface Score { count: number, totalCount: number, points: number, total: number }
interface Learnt { count: number, totalCount: number }
/** A page of the notebook with the title of the list it is in (game.ts notebookPages). */
type TitledPage = Page & { title?: string };

// The pad's section names buttons, not keys, so a moved key doesn't rename them.
const PAD_SECTION = 'On a gamepad';
export function helpHtml(bindings: Bindings = {}): string {
  const keys = CONTROLS.filter((s) => s.title !== PAD_SECTION);
  const pad = CONTROLS.filter((s) => s.title === PAD_SECTION);
  return relabelKbd(controlsHtml(keys), bindings) + controlsHtml(pad);
}

/**
 * A prompt with its keys named as they are now (#1898): on a pad `rewrite` (padPrompt) gives the buttons, otherwise the main key and each
 * chip's key are the ones the player has chosen; `keyLabel` is the main key as the HUD draws it ('E', 'hold E'), and any key token in the
 * text is put in (keysNow.ts, which knows the pad).
 */
export function promptKeys(normal: NormalPrompt | null, rewrite: ((p: NormalPrompt | null) => NormalPrompt | null | undefined) | false | null = null): NormalPrompt | null {
  if (!normal) return null;
  const rewritten = rewrite ? rewrite(normal) : normal;
  if (!rewritten) return null;
  // Each chip's key is the pad's button where it has one there, otherwise the key the player chose (padPrompt alone keeps the usual letter).
  const keyed = { ...rewritten, keys: normal.keys.map(([key, label]): [string, string] => [keyNow(key, bindingsNow(), padNow()), label]) };
  const main = keyed.keyLabel ?? keyNow(keyed.key ?? 'E', bindingsNow());
  return {
    ...keyed,
    ...(keyed.action ? { action: keysIn(keyed.action), keyLabel: keyed.keyLabel ?? (keyed.hold ? `hold ${main}` : main) } : {}),
    ...(keyed.info ? { info: keysIn(keyed.info) } : {}),
    keys: keyed.keys.map(([key, label]): [string, string] => [key, keysIn(label)]),
  };
}

/** The meter by the prompt while E is held on a step by hand (#2187, workshop/holdMeter.ts): every position along the bar 0 to 1. */
export interface MeterView {
  kind: 'hold' | 'turn';
  fill: number;
  band: [number, number] | null; // where letting go is good
  past: number | null; // where too far begins, to the bar's end
  zone: 'short' | 'good' | 'over' | null;
  word: string;
  stock: number | null; // a turn step's stock mark
  stops: [boolean, boolean]; // a turn step's ends where held on it is forced
}

/** The meter's size and place (its Tune group, "Hold meter"): px. */
export interface MeterLook {
  width: number;
  height: number;
  gap: number;
}

export class Hud {
  declare root: HTMLElement;
  declare crosshair: HTMLElement;
  declare prompt: HTMLElement;
  declare status: HTMLElement;
  declare toastEl: HTMLElement;
  declare captionEl: HTMLElement;
  declare captionTimer: number;
  declare help: HTMLElement;
  declare toastTimer: number;
  declare bucket: HTMLElement;
  declare fadeEl: HTMLElement;
  declare promptSig: string | undefined;
  declare meterEl: HTMLElement | null;
  declare meterOn: boolean;
  declare meterSig: string;

  constructor(root: HTMLElement) {
    this.root = root;
    this.crosshair = this.el('div', 'crosshair');
    this.prompt = this.el('div', 'prompt');
    this.status = this.el('div', 'status');
    this.toastEl = this.el('div', 'toast');
    this.toastEl.style.opacity = '0';
    this.captionEl = this.el('div', 'caption');
    this.captionEl.style.opacity = '0';
    this.captionTimer = 0;
    this.help = this.el('div', 'help');
    this.showKeys(loadBindings(keyStorage()));
    window.addEventListener?.(KEYS_EVENT, (e: Event) => {
      const detail = 'detail' in e ? e.detail : null; // the editor's bindings (start/keyEditor.ts), always from rebind
      this.showKeys(isBindings(detail) ? detail : {});
    });
    this.help.style.display = 'none';
    this.toastTimer = 0;
    this.bucket = this.el('div', 'bucket');
    this.bucket.style.display = 'none';
    this.fadeEl = this.el('div', 'fade');
    this.fadeEl.style.opacity = '0';
    this.meterEl = null; // built the first time a hold shows it
    this.meterOn = false;
    this.meterSig = '';
  }

  /** The black screen for a cut away (0 clear, 1 black). */
  setFade(v: number): void {
    this.fadeEl.style.opacity = String(v);
  }

  el(tag: string, cls: string): HTMLElement {
    const e = document.createElement(tag);
    e.className = cls;
    this.root.appendChild(e);
    return e;
  }

  /**
   * What you can do with what you're looking at, as the interaction module's one shape (`normalisePrompt`):
   * { action, hold?, keys? } is what E (or holding E) does, with the other keys that work as [key, what it does] chips;
   * { info, keys? } is a line with nothing to press. `rewrite` is set while you are playing on a pad: it takes the normalised prompt and
   * returns it with its keys as the pad's buttons (`padPrompt`). Without it the keys are the ones the player has chosen, and any key token in
   * the text is the key or button that does it now (#1898).
   */
  setPrompt(prompt: RawPrompt, rewrite: ((p: NormalPrompt | null) => NormalPrompt | null | undefined) | false | null = null): void {
    const p = promptKeys(normalisePrompt(prompt), rewrite);
    const sig = promptSignature(p);
    if (this.promptSig === sig) return;
    this.promptSig = sig;
    const el = this.prompt;
    el.replaceChildren();
    if (!p) {
      if (this.meterOn) this.placeMeter(); // the moment past a job's last window, with nothing left to look at
      return;
    }
    const chip = (key: string, label: string, cls = ''): HTMLSpanElement => {
      const row = document.createElement('span');
      row.className = `prompt-item ${cls}`;
      const k = document.createElement('kbd');
      k.textContent = key;
      row.append(k, document.createTextNode(label));
      return row;
    };
    if (p.action) el.appendChild(chip(p.keyLabel ?? '', p.action, 'prompt-main'));
    else {
      const line = document.createElement('span');
      line.className = 'prompt-item';
      line.textContent = p.info ?? null;
      el.appendChild(line);
    }
    if (p.note) {
      // What each way of a setting does while its job by hand waits (#2211): under the words, over the keys, wrapped inside the prompt's width.
      const note = document.createElement('div');
      note.className = 'prompt-note';
      note.textContent = p.note;
      el.appendChild(note);
    }
    if (p.keys.length) {
      const row = document.createElement('div');
      row.className = p.action ? 'prompt-keys' : 'prompt-keys prompt-keys-bare';
      for (const [key, label] of p.keys) row.appendChild(chip(key, label));
      el.appendChild(row);
    }
    if (this.meterOn) this.placeMeter();
  }

  /**
   * The meter in the prompt, under its words and over its other keys (#2187), or none. Inside the prompt so it goes wherever the prompt
   * goes: every close-up screen hides the prompt, and the meter with it. The zone sets how the fill is drawn as well as its words: thin short
   * of the window, full and edged in it, striped past it (style.css), so it reads without the colours.
   */
  setMeter(m: MeterView | null, look: MeterLook): void {
    this.meterOn = !!m;
    if (!m) {
      this.meterEl?.remove();
      this.meterSig = '';
      return;
    }
    const el = this.meterEl ?? this.buildMeter();
    const sig = `${m.kind} ${m.zone} ${m.fill.toFixed(3)} ${m.band} ${m.past} ${m.stock} ${m.stops} ${m.word} ${look.width} ${look.height} ${look.gap}`;
    if (sig === this.meterSig && el.parentNode === this.prompt) return; // a hold's frames where nothing on the bar moved
    this.meterSig = sig;
    const [bar, band, past, fill, lo, hi, stock, word] = Array.from(el.querySelectorAll<HTMLElement>('[data-part]'));
    const pc = (x: number): string => `${(x * 100).toFixed(1)}%`;
    el.dataset.kind = m.kind;
    el.dataset.zone = m.zone ?? 'none';
    el.style.marginTop = `${look.gap}px`;
    bar.style.width = `${look.width}px`;
    bar.style.height = `${look.height}px`;
    band.hidden = !m.band;
    if (m.band) Object.assign(band.style, { left: pc(m.band[0]), width: pc(m.band[1] - m.band[0]) });
    past.hidden = m.past === null;
    if (m.past !== null) past.style.left = pc(m.past);
    fill.style.width = pc(m.fill);
    stock.hidden = m.stock === null;
    if (m.stock !== null) stock.style.left = pc(m.stock);
    lo.hidden = !m.stops[0];
    hi.hidden = !m.stops[1];
    if (word.textContent !== m.word) word.textContent = m.word;
    if (el.parentNode !== this.prompt) this.placeMeter();
  }

  /** The meter's parts, made once: the bar with its window, too far, fill, stock mark and stops, and its words. */
  buildMeter(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'meter';
    const part = (cls: string, tag = 'div'): HTMLElement => {
      const e = document.createElement(tag);
      e.className = cls;
      e.dataset.part = cls;
      return e;
    };
    const bar = part('meter-bar');
    bar.append(part('meter-band'), part('meter-past'), part('meter-fill'), part('meter-stop meter-lo'), part('meter-stop meter-hi'), part('meter-stock')); // stops and the mark over the fill
    el.append(bar, part('meter-word', 'span'));
    this.meterEl = el;
    return el;
  }

  /** Puts the meter under the prompt's words, before its row of other keys; alone in it when it has none (past a job's last window). */
  placeMeter(): void {
    if (!this.meterEl) return;
    this.prompt.insertBefore(this.meterEl, this.prompt.querySelector('.prompt-keys'));
  }

  setStatus(raw: string): void {
    const text = keysIn(raw);
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  toast(text: string, seconds = 2.2): void {
    this.toastEl.textContent = keysIn(text);
    this.toastEl.style.opacity = '1';
    this.toastTimer = seconds;
  }

  /** What she says, at the bottom of the screen. */
  caption(text: string, seconds = 3): void {
    this.captionEl.textContent = text;
    this.captionEl.style.opacity = '1';
    this.captionTimer = seconds;
  }

  /** The help panel with the keys the player has chosen written on it. */
  showKeys(bindings: Bindings): void {
    setBindingsNow(bindings);
    this.help.innerHTML = helpHtml(bindings);
  }

  toggleHelp(force?: boolean): void {
    const show = force ?? this.help.style.display === 'none';
    this.help.style.display = show ? 'block' : 'none';
  }

  /**
   * The bucket list as a notebook open at one spread (two pages), items crossed off in pen. `pages` come from achievements/pages.ts
   * and `score` from Achievements; returns the spread it showed (clamped) and how many there are.
   */
  showBucket(pages: TitledPage[], score: Score, spread = 0, learnt: Learnt | null = null): { spread: number, count: number } {
    const esc = (t: unknown): string => keysIn(String(t)).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const all = spreads(pages);
    const at = Math.max(0, Math.min(spread, all.length - 1));
    const page = (pg: Page | null, n: number): string => {
      if (!pg) return '<div class="nb-page"></div>';
      const lines = pg.lines
        .map((l) =>
          'heading' in l
            ? `<h3>${esc(l.heading)}</h3>`
            : `<div class="nb-item${l.entry.done ? ' done' : ''}${l.entry.points ? '' : ' learnt'}"><b></b><span>${esc(l.entry.name)}<small>${esc(l.entry.hint)}</small></span>${l.entry.points ? `<i>${l.entry.points}</i>` : ''}</div>`,
        )
        .join('');
      return `<div class="nb-page">${lines}<em>${n}</em></div>`;
    };
    const [left, right]: [TitledPage | null, TitledPage | null] = all[at] ?? [null, null];
    const learning = left?.title === 'Things I\'ve learnt' && learnt;
    this.bucket.innerHTML =
      `<div class="nb-title"><h2>${esc(left?.title ?? 'Bucket list')}</h2><span>${learning ? `${learnt.count} of ${learnt.totalCount} found` : `${score.count} of ${score.totalCount} done &middot; ${score.points} of ${score.total} points`}</span></div>` +
      `<div class="nb-foot">${at > 0 ? '&larr; ' : ''}turn the page${at < all.length - 1 ? ' &rarr;' : ''} &middot; ${esc('[Tab] to close')}</div>` +
      `<div class="nb-spread">${page(left, at * 2 + 1)}${page(right, at * 2 + 2)}</div>`;
    this.bucket.style.display = 'block';
    return { spread: at, count: all.length };
  }

  hideBucket(): void {
    this.bucket.style.display = 'none';
  }

  /** The controls help is showing (H). */
  get helpOpen(): boolean {
    return this.help.style.display !== 'none';
  }

  get bucketOpen(): boolean {
    return this.bucket.style.display !== 'none';
  }

  setCrosshairVisible(v: boolean): void {
    this.crosshair.style.display = v ? 'block' : 'none';
  }

  update(dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.style.opacity = '0';
    }
    if (this.captionTimer > 0) {
      this.captionTimer -= dt;
      if (this.captionTimer <= 0) this.captionEl.style.opacity = '0';
    }
  }
}
