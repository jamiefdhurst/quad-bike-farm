import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Hud } from '../src/hud/hud.ts';
import { DEFAULT_HOLD_METER_PARAMS, holdMeter, turnMeter } from '../src/workshop/holdMeter.ts';

// The hold meter as the HUD draws it (#2187): in the prompt, under its words and over its other keys, the zone on the page so the fill is
// drawn differently in each part (style.css), the band, too far, the stock mark and the stops shown only where they are.

/** A bare stand-in for a page element: children, classes, data, style and the few lookups the HUD makes. */
function el(tag = 'div') {
  const e = {
    tagName: tag.toUpperCase(), className: '', style: {}, dataset: {}, hidden: false, children: [], parentNode: null, innerHTML: '',
    get textContent() { return this._text ?? this.children.map((c) => c.textContent).join(''); },
    set textContent(t) { this._text = t; this.children = []; },
    get firstChild() { return this.children[0] ?? null; },
    appendChild(c) { return this.insertBefore(c, null); },
    append(...cs) { for (const c of cs) this.appendChild(c); },
    insertBefore(c, ref) {
      c.parentNode?.children.splice(c.parentNode.children.indexOf(c), 1);
      const i = ref ? this.children.indexOf(ref) : -1;
      if (i < 0) this.children.push(c);
      else this.children.splice(i, 0, c);
      c.parentNode = this;
      return c;
    },
    remove() { if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1); this.parentNode = null; },
    replaceChildren() { for (const c of [...this.children]) c.remove(); this._text = undefined; },
    all() { return this.children.flatMap((c) => [c, ...c.all()]); },
    querySelector(sel) { return this.all().find((c) => c.className.split(' ').includes(sel.slice(1))) ?? null; },
    querySelectorAll() { return this.all().filter((c) => c.dataset.part); },
  };
  return e;
}

const LOOK = DEFAULT_HOLD_METER_PARAMS;
const saved = {};
beforeEach(() => {
  for (const k of ['document', 'window']) saved[k] = globalThis[k];
  globalThis.document = { createElement: el, createTextNode: (t) => Object.assign(el('#text'), { textContent: t }) };
  globalThis.window = {};
});
afterEach(() => {
  for (const k of ['document', 'window']) globalThis[k] = saved[k];
});

const part = (hud, name) => hud.meterEl.all().find((c) => c.dataset.part?.split(' ').includes(name));

describe('the hold meter on the HUD (#2187)', () => {
  it('sits in the prompt under its words and over its keys, and stays there when the prompt is drawn again', () => {
    const hud = new Hud(el());
    hud.setPrompt({ action: 'Do the bowl screws up', hold: true, keys: [['G', 'Put it down']] });
    hud.setMeter(holdMeter(0.3, 0.6, 1.3), LOOK);
    expect(hud.prompt.children.map((c) => c.className)).toEqual(['prompt-item prompt-main', 'meter', 'prompt-keys']);
    hud.setPrompt({ action: 'Do the bowl screws up, tighter', hold: true, keys: [['G', 'Put it down']] });
    expect(hud.prompt.children.map((c) => c.className)).toEqual(['prompt-item prompt-main', 'meter', 'prompt-keys']);
    hud.setMeter(null, LOOK);
    expect(hud.prompt.children.map((c) => c.className)).toEqual(['prompt-item prompt-main', 'prompt-keys']);
  });

  it('shows even with the prompt empty, as the moment past a last step\'s window has none', () => {
    const hud = new Hud(el());
    hud.setPrompt({ action: 'Do the bowl screws up', hold: true });
    hud.setMeter(holdMeter(1.3, 0.6, 1.3), LOOK);
    hud.setPrompt(''); // the job is over, and so is its part's prompt
    expect(hud.meterEl.parentNode).toBe(hud.prompt);
  });

  it('puts the zone on the page, short, good and over, with its words', () => {
    const hud = new Hud(el());
    hud.setPrompt({ action: 'Do the bowl screws up', hold: true });
    for (const [held, zone, word] of [[0.3, 'short', 'Loose'], [1, 'good', 'Good'], [1.3, 'over', 'Too tight']]) {
      hud.setMeter(holdMeter(held, 0.6, 1.3), LOOK);
      expect(hud.meterEl.dataset.zone).toBe(zone);
      expect(part(hud, 'meter-word').textContent).toBe(word);
      expect(part(hud, 'meter-band').hidden).toBe(false);
      expect(part(hud, 'meter-past').hidden).toBe(false);
    }
    expect(part(hud, 'meter-stock').hidden).toBe(true);
    expect(part(hud, 'meter-lo').hidden).toBe(true);
  });

  it('a hold with no window has no band and no too far', () => {
    const hud = new Hud(el());
    hud.setPrompt({ action: 'Undo the float bowl', hold: true });
    hud.setMeter(holdMeter(0.5, 1, 0), LOOK);
    expect(hud.meterEl.dataset.zone).toBe('none');
    expect(part(hud, 'meter-band').hidden).toBe(true);
    expect(part(hud, 'meter-past').hidden).toBe(true);
    expect(part(hud, 'meter-fill').style.width).toBe('50.0%');
  });

  it('a turn step shows its stock mark and only the stops that are forced', () => {
    const hud = new Hud(el());
    hud.setPrompt({ action: 'Pump the front left up', hold: true });
    hud.setMeter(turnMeter({ at: 4, lo: 2, hi: 10, stock: 4, forcedLo: false, forcedHi: true }), LOOK);
    expect(hud.meterEl.dataset.kind).toBe('turn');
    expect(part(hud, 'meter-stock').hidden).toBe(false);
    expect(part(hud, 'meter-stock').style.left).toBe('25.0%');
    expect(part(hud, 'meter-lo').hidden).toBe(true);
    expect(part(hud, 'meter-hi').hidden).toBe(false);
    expect(part(hud, 'meter-word').textContent).toBe('On the mark');
  });
});

describe("what each way does, in a waiting adjustment's prompt (#2211)", () => {
  const WAYS = 'In: a faster, steadier tickover. Out: a quieter, lazier one';
  const waiting = { action: 'Wind the idle screw in a click at a time', hold: true, keys: [['E', 'Tap when it is right: done'], ['Shift', 'Hold it as well to turn the other way']], note: WAYS };

  it('is drawn in the prompt, under its words and over its keys, and goes when the prompt has none', () => {
    const hud = new Hud(el());
    hud.setPrompt(waiting);
    expect(hud.prompt.children.map((c) => c.className)).toEqual(['prompt-item prompt-main', 'prompt-note', 'prompt-keys']);
    expect(hud.prompt.querySelector('.prompt-note').textContent).toBe(WAYS);
    hud.setPrompt({ ...waiting, note: undefined }); // E held: the meter has its place
    expect(hud.prompt.querySelector('.prompt-note')).toBeNull();
  });

  it("wraps inside the prompt's width in the keys row's own type, never widening it", () => {
    const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
    const rule = (sel) => new RegExp(`\\n${sel.replace('.', '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    const note = rule('.prompt-note');
    expect(note).toMatch(/contain: inline-size;/); // no width of its own: the prompt's words and keys set it
    expect(note).toMatch(/white-space: normal;/); // the prompt itself is nowrap
    expect(rule('.prompt')).toMatch(/white-space: nowrap;/);
    const keys = rule('.prompt-keys');
    for (const prop of ['font-size', 'color']) expect(note, prop).toContain(new RegExp(`${prop}: [^;]+;`).exec(keys)[0]);
    expect(note).not.toMatch(/font-family|background|border/); // no new font, colour or frame
  });
});
