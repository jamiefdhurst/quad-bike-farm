// What a prompt says on a gamepad. The interaction prompts are written with keyboard letters; when you last used a pad, `padPrompt`
// rewrites their keys as the button that does the same thing where you are (the maps are the ones in gamepad.js, footKeys and
// rideKeys). A key with no button of its own is on the ring (R3). Pure, so tests/padLabels.test.js can hold it to gamepad.js.

import { radialItems } from './gamepad.ts';

/** What of a normalised prompt (interaction/prompt.js) the pad's labels read and write. */
export interface PadPromptLike {
  keys: [string, string][];
  action?: unknown;
  key?: string | null;
  hold?: boolean;
  keyLabel?: string;
}

// Key code -> button, per place. 'foot' is on foot; 'ride' is driving, or on the back; 'menu' the bench or the girls' wheel, which the pad
// works with buttons of its own (gamepad.js menuKeys): A presses, B backs out, the D-pad picks; 'notebook' every other close-up, where A
// and B only close it (padHost.ts context).
export const PAD_BUTTONS: Record<string, Record<string, string>> = {
  foot: { KeyE: 'A', KeyG: 'B', Enter: 'RB', KeyX: 'X', Space: 'Y', KeyV: 'LT', ShiftLeft: 'LB', ArrowLeft: 'D-pad left', ArrowRight: 'D-pad right' },
  ride: { KeyE: 'B', Enter: 'A', KeyL: 'X', Space: 'Y', KeyB: 'RB', KeyC: 'L3', KeyW: 'RT', KeyS: 'LT' },
  menu: { KeyE: 'A', KeyB: 'B', Escape: 'B', KeyW: 'D-pad up', KeyS: 'D-pad down', ArrowLeft: 'D-pad left', ArrowRight: 'D-pad right' },
  notebook: { KeyB: 'B', Escape: 'B' },
};

/** The code a prompt's key letter stands for: 'G' is KeyG, '6' Digit6, '[' BracketLeft, 'Enter' itself. */
export function keyCode(label: string): string {
  if (label === 'Esc') return 'Escape';
  if (label === 'Shift') return 'ShiftLeft';
  if (label === '[') return 'BracketLeft'; // the hand throttle's and the spark lever's chip, '[ ]' (#2236)
  if (label === ']') return 'BracketRight';
  if (/^[A-Z]$/.test(label)) return `Key${label}`;
  if (/^[0-9]$/.test(label)) return `Digit${label}`;
  return label;
}

/** The button for a key label ('E', 'Enter') where you are ('foot' or 'ride'), or null if it has none, or the ring is where it lives. */
export function padButton(label: string, mode: string): string | null {
  const code = keyCode(label);
  const own = PAD_BUTTONS[mode]?.[code];
  if (own) return own;
  return mode !== 'menu' && mode !== 'notebook' && radialItems(mode).some((i) => i.key === code) ? 'R3 ring' : null; // a screen has no ring
}

/**
 * A normalised prompt (interaction/prompt.js) with its keys as buttons: `keyLabel` is the main key's button (the HUD draws it in place
 * of E or Enter) and the chips' keys are changed in the same way. A key with no button stays as the letter it is.
 */
export function padPrompt<P extends PadPromptLike>(p: P | null | undefined, mode: string | null | undefined): P | null | undefined {
  if (!p || !mode) return p;
  const out: P = { ...p, keys: p.keys.map(([key, label]): [string, string] => [padButton(key, mode) ?? key, label]) };
  if (p.action) {
    const b = padButton(p.key ?? 'E', mode);
    if (b) out.keyLabel = p.hold ? `hold ${b}` : b;
  }
  return out;
}
