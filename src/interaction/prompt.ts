/**
 * The one prompt. Everything you can use says what it is in the same shape, whatever wrote it:
 *
 *   { action, hold?, key?, keys? }   E (or hold E) does `action`, or `key` does: Enter for a person you talk to, Space for getting on
 *                              or in a vehicle (#2119); `keys` are other [key, what it does] chips under it
 *   { info, keys? }            nothing to press: a line saying why not ("The jerry can is full")
 *
 * An interactable's `prompt()` may return a string (an E action), `{ text }` (an info line) or either shape above; older prompts
 * write "Hold [E] to fill it" and "   ·   [G] put it down" into the text (a key as its token, #1898), which is read here so they show the same
 * as the rest; the HUD puts the key that does it now in place of each token.
 * Pure, so tests/prompt.test.js can hold every shape to it.
 */

/** A key and what it does, as a chip under the prompt: ['G', 'Put the can down']. */
export type KeyChip = [string, string];

/** A prompt as an interactable writes it, in any of its shapes. */
export interface PromptObject {
  action?: string;
  info?: string;
  text?: string;
  hold?: boolean;
  key?: string;
  keys?: KeyChip[];
  keyLabel?: string; // the pad's button for the main key, once input/padLabels.ts has rewritten it
  note?: string; // a short line under the words and over the chips: what each way of a setting does while its job waits (#2211)
}

/** Whatever an interactable's prompt() returns: a string, a shape, or nothing to show. */
export type RawPrompt = string | PromptObject | null | undefined | false;

/** A prompt in its one shape: an action or an info line, with its chips. */
export interface NormalPrompt extends PromptObject {
  keys: KeyChip[];
}

const SEP = /\s+·\s+/;

const upFirst = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "[G] put the can down" or "[T] to tip it" as ['G', 'Put the can down'], or null when the part does not start with a key. */
export function keyChip(part: string): KeyChip | null {
  const m = /^\[?([A-Z0-9])\]?\s+(?:to\s+)?(.+)$/.exec(part.trim());
  return m ? [m[1], upFirst(m[2])] : null;
}

/** Whatever an interactable returned, as { action, hold, keys } or { info, keys }, or null for nothing to show. */
export function normalisePrompt(p: RawPrompt): NormalPrompt | null {
  if (!p) return null;
  if (typeof p === 'object' && (p.action || p.info) && !('text' in p)) return { ...p, keys: p.keys ?? [] };
  const act = typeof p === 'string';
  const [first, ...rest] = (act ? p : (p.text ?? '')).split(SEP);
  const keys: KeyChip[] = [...((act ? undefined : p.keys) ?? [])]; // a string has no keys
  const extra: string[] = [];
  for (const part of rest) {
    const chip = keyChip(part);
    if (chip) keys.push(chip);
    else extra.push(part);
  }
  const line = [first, ...extra].join(', ');
  if (!line && !keys.length) return null;
  const hold = /^hold (?:e|\[e\]) to /i.exec(line);
  if (hold) return { action: upFirst(line.slice(hold[0].length)), hold: true, keys };
  return act ? { action: line, keys } : { info: line, keys };
}

/** A stable string for a normalised prompt, so the HUD only rebuilds it when it changes. */
export function promptSignature(p: NormalPrompt | null | undefined): string {
  return p ? JSON.stringify(p) : '';
}
