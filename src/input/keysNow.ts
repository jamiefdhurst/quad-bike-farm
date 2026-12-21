// The keys as they are now, for a message that names one (#1898). The HUD keeps it: the bindings from the key editor, and while a pad is in
// use where you are ('foot' or 'ride'). Anything that shows a message with a key token in it ('Hold [E] to pour') puts it through `keysIn`,
// so a moved key and a pad's button are named right wherever the message is shown: a toast, a prompt, a close-up screen's hint line, a board.

import { keyText } from './keyMap.ts';
import type { Bindings } from './keyMap.ts';

let bindings: Bindings = {};
let padMode: string | null = null;

/** The keys the player has chosen (the HUD hands them in when they load and when the editor changes them). */
export function setBindingsNow(next: Bindings): void {
  bindings = next;
}

/** Where a pad is in use, 'foot' or 'ride', or null when the keyboard was the last thing touched (the HUD, each frame). */
export function setPadNow(mode: string | null): void {
  padMode = mode;
}

/** A close-up the pad works its own way: 'menu' the bench or the girls' wheel, 'notebook' any other close-up (padLabels.ts PAD_BUTTONS). */
export type ScreenPad = 'menu' | 'notebook';

/** The pad's place now, or null on the keyboard: on a close-up screen (`screen`) a pad works with that screen's buttons. */
export function padNow(screen: ScreenPad | null = null): string | null {
  return padMode && (screen ?? padMode);
}

/** A message with its key tokens as the keys that do them now, or the pad's buttons. `screen` for a close-up screen's or the wheel's text. */
export function keysIn(text: string, screen: ScreenPad | null = null): string {
  return keyText(text, bindings, padNow(screen));
}

/** The keys moved, as the editor has them now. */
export const bindingsNow = (): Bindings => bindings;
