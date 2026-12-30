// Remappable keys. The game reads keys by the code they have on a standard keyboard ('KeyE', 'Space'), and the pad hands in the same
// codes, so those codes are the actions. A rebinding is a physical key standing in for an action's code, applied in Input.onKeyDown;
// nothing else in the game knows about it. Pure, so it is tested (tests/keyMap.test.js).
//
// A message never has a key's name typed into it (#1898): it names the key by a token, the key's cap in square brackets ('Hold [E] to fill the
// jerry can', '[G] put it down'), and `keyText` puts in the key that does that now, or the pad's button while a pad is in use.

import { keyCode, padButton } from './padLabels.ts';

export const KEYS_STORAGE_KEY = 'quadBikeFarmKeys';
export const KEYS_EVENT = 'quadbikekeyschange';

/** A group of the keys the editor lists: [game code, what it does]. */
export interface ActionGroup {
  group: string;
  keys: [string, string][];
}

/** The keys moved: { action code: physical key }. */
export type Bindings = Record<string, string>;

/** Physical key -> the code the game reads, or null for a key whose action has moved off it. */
export type KeyMap = Map<string, string | null>;

/** Where the bindings are kept: the browser's localStorage, or a stand-in. */
type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// The keys that can be moved, in the order the editor lists them: [game code, what it does]. A key that does several things in different
// places (E, G) lists the main ones. Esc, Tab, Enter, the arrows, the tuning panel and console keys and Shift/Alt are fixed.
export const ACTIONS: ActionGroup[] = [
  { group: 'Moving and riding', keys: [
    ['KeyW', 'Walk forwards, throttle'],
    ['KeyS', 'Walk back, brake'],
    ['KeyA', 'Walk left, steer left'],
    ['KeyD', 'Walk right, steer right'],
    ['Space', 'Get on or in (on foot), parking brake, handbrake'],
    ['KeyC', 'Look back (hold)'],
    ['KeyV', 'Look closer from any seat, push a quad (hold)'],
    ['KeyB', 'Reverse; on foot, looking at the vehicle, stop a job by hand'],
    ['KeyT', 'Right a tipped quad, tip a tub, fold ramps or the sprayer boom, lower or lift the harrow tines, work the mower\'s blade'],
  ] },
  { group: 'Using things', keys: [
    ['KeyE', 'Interact, hook on or off, get off'],
    ['KeyG', 'Put down what you hold, 2WD or 4WD, low range'],
    ['KeyX', 'Wind the winch, wipe your view, the wipers'],
    ['KeyY', 'Dipstick, tickle the old bike’s carb'],
    ['KeyJ', 'Hook a trailer on or off, from the seat'],
    ['KeyL', 'Horn (hold)'],
    ['Digit7', 'Raise the camera'],
    ['Digit8', 'Photo mode'],
    ['Digit6', 'Wave'],
  ] },
  { group: 'Engine and gearbox', keys: [
    ['KeyK', 'Ignition, key'],
    ['KeyR', 'Crank (hold)'],
    ['KeyP', 'Lights, starting handle'],
    ['Digit9', 'Spotlamps (once fitted at the bench), and a bodged light bar\'s toggle'],
    ['KeyQ', 'More choke, hand throttle'],
    ['KeyZ', 'Less choke'],
    ['KeyF', 'Fuel tap'],
    ['KeyO', 'Pull-start or kickstart, stop knob (tractor)'],
    ['KeyU', 'Diff lock, dip the tank'],
    ['Digit0', 'Neutral'],
    ['Digit1', 'Gear 1'],
    ['Digit2', 'Gear 2'],
    ['Digit3', 'Gear 3'],
    ['Digit4', 'Gear 4'],
    ['Digit5', 'Gear 5'],
  ] },
  { group: 'Switches and the cab', keys: [
    ['Comma', 'Left indicator'],
    ['Period', 'Right indicator'],
    ['Equal', 'Hazards'],
    ['Semicolon', 'Seat belt'],
    ['KeyI', 'Radio'],
    ['BracketRight', 'Raise the bale arms, hand throttle out, advance the old bike’s spark'],
    ['BracketLeft', 'Lower the bale arms, hand throttle in, retard the old bike’s spark'],
  ] },
  { group: 'Screens', keys: [
    ['KeyH', 'Help'],
    ['KeyM', 'Farm map'],
    ['KeyN', 'Mute'],
  ] },
];

export const ACTION_CODES: string[] = ACTIONS.flatMap((g) => g.keys.map(([code]) => code));
const NAMES = new Map(ACTIONS.flatMap((g) => g.keys));
export const actionName = (code: string): string => NAMES.get(code) ?? code;

// Keys a physical key can't be taken from or given to an action: the game and the browser use them as they are.
const FIXED = new Set([
  'Escape', 'Tab', 'Enter', 'Backquote', 'Backslash', 'IntlBackslash', 'Backspace', 'CapsLock', 'ContextMenu',
  'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);
/** Whether a physical key can stand in for an action: a key's code, and not one of the fixed ones. False for anything not a string. */
export const canBind = (physical: unknown): physical is string =>
  typeof physical === 'string' && physical.length > 0 && !FIXED.has(physical) && !/^F\d+$/.test(physical);

const LABELS: Record<string, string> = { Escape: 'Esc', Space: 'Space', Comma: ',', Period: '.', Equal: '=', Semicolon: ';', BracketLeft: '[', BracketRight: ']', Minus: '-', Quote: "'",
  Slash: '/', Backquote: '`', Backslash: '\\',
  // The fixed keys a chip ('Shift', #2231) or the key editor's refusal can name, written as on the cap rather than as their codes.
  ShiftLeft: 'Shift', ShiftRight: 'Shift', AltLeft: 'Alt', AltRight: 'Alt', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', MetaLeft: 'Cmd', MetaRight: 'Cmd',
  CapsLock: 'Caps Lock', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };

/** What a key is called on the keycap, as the help page writes it: 'KeyE' is E, 'Digit5' is 5. */
export function keyLabel(code: string): string {
  if (LABELS[code]) return LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `Num ${code.slice(6)}`;
  return code;
}

/** The physical key that does `code` now. */
export const physicalFor = (bindings: Bindings | null | undefined, code: string): string => bindings?.[code] ?? code;

/** A key named in a message: its cap in square brackets, '[E]', '[Enter]', '[7]'. */
export const KEY_TOKEN = /\[(Enter|Space|Esc|Tab|[A-Z0-9])\]/g;

/**
 * What a key written as its cap ('E', 'Enter', '7') is called now: the key that does that action under `bindings`, or with `padMode`
 * ('foot', 'ride' or 'menu', while a pad is in use) the pad's button for it there, falling back to the key where it has none.
 */
export function keyNow(label: string, bindings: Bindings | null | undefined, padMode: string | null = null): string {
  if (label.includes(' ')) return label.split(' ').map((one) => keyNow(one, bindings, padMode)).join(' '); // a chip's pair, 'Q Z'
  const pad = padMode ? padButton(label, padMode) : null;
  if (pad) return pad;
  return keyLabel(physicalFor(bindings, keyCode(label)));
}

/** A message with each key token ('Hold [E] to pour') as the key that does it now, or the pad's button (keyNow). */
export function keyText(text: string, bindings: Bindings | null | undefined, padMode: string | null = null): string {
  return text.includes('[') ? text.replace(KEY_TOKEN, (_m: string, label: string) => keyNow(label, bindings, padMode)) : text;
}

/**
 * Bindings are { action code: physical key } for the ones moved. Moving one onto a key another action holds swaps them, so no two
 * actions ever share a key; moving it onto a key no action uses leaves its old key doing nothing. Returns a new object.
 */
export function rebind(bindings: Bindings, code: string, physical: unknown): Bindings {
  if (!ACTION_CODES.includes(code) || !canBind(physical)) return { ...bindings };
  const next = { ...bindings };
  const old = physicalFor(next, code);
  if (physical === old) return next;
  const holder = ACTION_CODES.find((c) => c !== code && physicalFor(next, c) === physical);
  if (holder) next[holder] = old;
  next[code] = physical;
  for (const c of Object.keys(next)) if (next[c] === c) delete next[c];
  return next;
}

/** Puts one action, or all of them, back where they started. */
export function resetBindings(bindings: Bindings, code?: string | null): Bindings {
  if (!code) return {};
  const next = { ...bindings };
  const mine = physicalFor(next, code);
  if (mine === code) return next;
  return rebind(next, code, code);
}

/** Whether something is a set of bindings: an object of key codes. The key editor's event (KEYS_EVENT) carries one. */
export function isBindings(raw: unknown): raw is Bindings {
  return !!raw && typeof raw === 'object' && Object.values(raw).every((v) => typeof v === 'string');
}

/** Keeps only what could be a set of bindings: known actions on usable keys. Replayed through rebind, so none share a key. */
export function cleanBindings(raw: unknown): Bindings {
  if (!raw || typeof raw !== 'object') return {};
  let out: Bindings = {};
  for (const [code, physical] of Object.entries(raw)) out = rebind(out, code, physical);
  return out;
}

/**
 * Physical key -> the code the game reads. A key not in the map is itself; a key that is null did something that has moved and does
 * nothing now.
 */
export function makeKeyMap(bindings: Bindings | null | undefined): KeyMap {
  const map: KeyMap = new Map();
  for (const code of ACTION_CODES) {
    const physical = physicalFor(bindings, code);
    if (physical !== code) map.set(physical, code);
  }
  for (const code of ACTION_CODES) if (physicalFor(bindings, code) !== code && !map.has(code)) map.set(code, null);
  return map;
}

/** The game's code for a physical key under `map` (null: it does nothing now). */
export function translate(map: KeyMap, physical: string): string | null {
  const code = map.get(physical); // a key in the map is a string or null, never undefined
  return code === undefined ? physical : code;
}

/**
 * The help page's HTML with each <kbd> of a moved key showing the key that does it now (the caller leaves out the pad's section: its
 * buttons are not keys).
 */
export function relabelKbd(html: string, bindings: Bindings | null | undefined): string {
  const byLabel = new Map<string, string>();
  for (const code of ACTION_CODES) {
    const physical = physicalFor(bindings, code);
    if (physical !== code) byLabel.set(keyLabel(code), keyLabel(physical));
  }
  if (!byLabel.size) return html;
  return html.replace(/<kbd>([^<]+)<\/kbd>/g, (m: string, text: string) => (byLabel.has(text) ? `<kbd>${byLabel.get(text)}</kbd>` : m));
}

/** The browser's localStorage, or null where it can't be had (a private window, blocked site data, tests). */
export function keyStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadBindings(storage: Pick<KeyStore, 'getItem'> | null | undefined): Bindings {
  try {
    return cleanBindings(JSON.parse(storage?.getItem(KEYS_STORAGE_KEY) ?? 'null'));
  } catch {
    return {};
  }
}

export function saveBindings(storage: Pick<KeyStore, 'setItem' | 'removeItem'> | null | undefined, bindings: Bindings): void {
  try {
    if (Object.keys(bindings).length) storage?.setItem(KEYS_STORAGE_KEY, JSON.stringify(bindings));
    else storage?.removeItem(KEYS_STORAGE_KEY);
  } catch {
    // not kept
  }
}
