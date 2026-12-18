// A value the code takes as there, checked where it is used (#1891): where the JavaScript would have thrown reading a property of it, this
// throws a TypeError naming what is missing, so nothing that worked before behaves differently. In core so every layer can use the one.

/** `x`, which the code here takes as there; a TypeError naming `what` if it is null or undefined. */
export function needs<T>(x: T | null | undefined, what: string): T {
  if (x === null || x === undefined) throw new TypeError(`${what} is missing`);
  return x;
}
