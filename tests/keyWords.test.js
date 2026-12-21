// A key named in a message comes from the key map (#1898): no string in src types a key's name ("Hold E", "G put it down"); a message
// names it by its token ('Hold [E] to fill it'), and the HUD puts in the key that does it now, or the pad's button.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { keysInWords, sourceStrings } from './helpers/keyWords.js';
import { KEY_TOKEN, keyText, rebind } from '../src/input/keyMap.ts';
import { PAD_BUTTONS, keyCode } from '../src/input/padLabels.ts';
import { keysIn, setBindingsNow, setPadNow } from '../src/input/keysNow.ts';
import { Hud, promptKeys } from '../src/hud/hud.ts';
import { normalisePrompt } from '../src/interaction/prompt.ts';

const ALL = sourceStrings();
const where = (s) => `${s.path}:${s.line}  ${s.text.slice(0, 90)}`;
const tokened = ALL.filter((s) => s.text.match(KEY_TOKEN));
const E_MOVED = rebind({}, 'KeyE', 'KeyQ'); // E's action on Q, and Q's on E

describe('a key named in a message', () => {
  it('is never typed into a string in src, outside the key map and the FAQ', () => {
    expect(ALL.filter((s) => keysInWords(s.text).length).map(where)).toEqual([]);
  });

  it('is named by a token in a few hundred strings, so the scan above is reading them', () => {
    expect(tokened.length).toBeGreaterThan(200);
  });

  it('with E moved to another key, no message still says E', () => {
    const still = tokened.filter((s) => keysInWords(keyText(s.text, E_MOVED)).some((k) => k.key === 'E'));
    expect(still.map(where)).toEqual([]);
    expect(keyText('Hold [E] to fill the jerry can   ·   [G] put it down', E_MOVED)).toBe('Hold Q to fill the jerry can   ·   G put it down');
  });

  it('with a pad in use, no message names a key that has a button there', () => {
    for (const mode of ['foot', 'ride']) {
      // A letter left is a button's name (A, B, X, Y) or a key the pad has no button for there.
      const buttons = Object.values(PAD_BUTTONS[mode]);
      const still = tokened.filter((s) => keysInWords(keyText(s.text, {}, mode)).some((k) => PAD_BUTTONS[mode][keyCode(k.key)] && !buttons.includes(k.key)));
      expect(still.map(where), mode).toEqual([]);
    }
    expect(keyText('Hold [E] to fill the jerry can   ·   [G] put it down', {}, 'foot')).toBe('Hold A to fill the jerry can   ·   B put it down');
  });

  it('fails a string that types a key, in each of the ways it finds one', () => {
    for (const t of ['Hold E to fill it', 'press Enter to talk', 'The can   ·   G put it down', 'Hose\nT to tip it', 'hold the brake (S)',
      'Flying: WASD', 'Shift+T tips it', '·   1 thumb round', 'Fold the boom out with T', '<div class="cl-keys">B to close</div>',
      'as if you had pressed E at it', 'turn the bars (A or D)', 'stop, then G']) expect(keysInWords(t), t).not.toEqual([]);
    for (const t of ['A number to buy it', 'L plates', '3.2 L gone', 'I can hear it', 'Hold [E] to fill it', '[G] put it down', 'Shift+[T]'])
      expect(keysInWords(t), t).toEqual([]);
  });
});

describe('the prompt names its keys as they are now', () => {
  beforeEach(() => {
    setBindingsNow({});
    setPadNow(null);
  });

  it('a moved E, at the jerry can and anything else E works', () => {
    setBindingsNow(E_MOVED);
    expect(promptKeys(normalisePrompt('Pick up the jerry can')).keyLabel).toBe('Q');
    expect(promptKeys(normalisePrompt({ text: 'Hold [E] to fill the jerry can   ·   [G] put the can down' }))).toMatchObject({
      action: 'Fill the jerry can', keyLabel: 'hold Q', keys: [['G', 'Put the can down']],
    });
    expect(promptKeys(normalisePrompt({ info: 'The tub is up', keys: [['E', 'Tap to take it off']] })).keys).toEqual([['Q', 'Tap to take it off']]);
  });

  it('as it always was with no key moved', () => {
    expect(promptKeys(normalisePrompt({ text: 'Hold [E] to fill the jerry can   ·   [G] put the can down' }))).toMatchObject({
      action: 'Fill the jerry can', keyLabel: 'hold E', keys: [['G', 'Put the can down']],
    });
    expect(promptKeys(normalisePrompt({ action: 'Talk to Amy', key: 'Enter' })).keyLabel).toBe('Enter');
  });

  it("a chip's key on a pad: its button there, or the key the player chose where it has none", () => {
    setBindingsNow(rebind({}, 'KeyP', 'KeyO'));
    setPadNow('foot');
    const p = promptKeys(normalisePrompt({ info: 'The starting handle', keys: [['P', 'Swing it'], ['G', 'Put it down']] }), (q) => q);
    expect(p.keys).toEqual([['O', 'Swing it'], ['B', 'Put it down']]);
  });

  it('a token in the words of a prompt, on a pad', () => {
    setPadNow('foot');
    expect(promptKeys(normalisePrompt('Unhook the winch   ·   hold [V] by the RB300 to wind in')).action).toBe('Unhook the winch, hold LT by the RB300 to wind in');
    setPadNow('ride');
    expect(promptKeys(normalisePrompt({ text: 'On the ramps   ·   hold [V] to push it up' })).info).toBe('On the ramps, hold V to push it up'); // no button for V riding
  });
});

describe('toasts, the status line and the close-ups', () => {
  // The HUD on a bare stand-in for the page: elements are objects that keep what is written to them.
  const saved = {};
  beforeEach(() => {
    for (const k of ['document', 'window']) saved[k] = globalThis[k];
    const el = () => ({ className: '', style: {}, textContent: '', innerHTML: '', appendChild() {}, replaceChildren() {} });
    globalThis.document = { createElement: el };
    globalThis.window = {};
    setPadNow(null);
  });
  afterEach(() => {
    for (const k of ['document', 'window']) globalThis[k] = saved[k];
    setBindingsNow({});
    setPadNow(null);
  });

  it('a toast and the status line name a moved key, and the pad\'s button', () => {
    const hud = new Hud({ appendChild() {} });
    hud.showKeys(E_MOVED);
    hud.toast('The pile is made: [E] to light it');
    hud.setStatus('Hose\nHold [E] to spray, [G] to put it back');
    expect(hud.toastEl.textContent).toBe('The pile is made: Q to light it');
    expect(hud.status.textContent).toBe('Hose\nHold Q to spray, G to put it back');
    setPadNow('foot');
    hud.toast('The pile is made: [E] to light it');
    expect(hud.toastEl.textContent).toBe('The pile is made: A to light it');
  });

  it("a close-up's hint line names only the buttons that work there on a pad", () => {
    setPadNow('foot');
    expect(keysIn('[W] [S] pick a job   ·   [E] start it   ·   [B] step away', 'menu')).toBe('D-pad up D-pad down pick a job   ·   A start it   ·   B step away');
    // On the key board, the manual and the rest, A and B only close the screen.
    expect(keysIn('[W] [S] pick a hook   ·   [E] take or hang back   ·   [B] step away', 'notebook')).toBe('W S pick a hook   ·   E take or hang back   ·   B step away');
    setPadNow(null);
    setBindingsNow(rebind({}, 'KeyB', 'KeyK'));
    expect(keysIn('[B] to close', 'notebook')).toBe('K to close');
  });
});
