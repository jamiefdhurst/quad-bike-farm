// What a farm save holds is JSON from the browser's storage, so nothing in it is trusted until it is checked. These guards check it, so the
// code that reads a save is typed by what it found rather than by an assertion (#1891). Each says what the JavaScript before it tested. In
// core, so every layer's restore can use them (the items' own keep their part of the save).

/** A plain object (not null, not an array): what `isObject` in farmSave tested. */
export function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Any object, arrays too: what `typeof v === 'object' && v !== null` tested, so its fields can be read as the JavaScript read them. */
export function isObjectLike(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** A finite number: `Number.isFinite(v)`, which is false for anything that isn't a number. */
export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** A whole number: `Number.isInteger(v)`. */
export function isInteger(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}

/**
 * `v[key]` read as JavaScript reads it, for a value not yet checked: undefined for null or undefined (as `v?.[key]`), and for anything else
 * the property, a number's or a string's too (always undefined for the keys a save uses).
 */
export function prop(v: unknown, key: string): unknown {
  return v === null || v === undefined ? undefined : Reflect.get(Object(v), key);
}

/** Chance in 0..1, from a seeded stream. */
export type Random = () => number;
