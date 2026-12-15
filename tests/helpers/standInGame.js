// A stand-in game for a feature's tests (#1885), built from the feature's `needs`: reading a name the feature named gives what the test put
// there (undefined if it put nothing), and reading any other name throws, so a feature that comes to depend on something new fails its test
// until it says so in `needs` (core/feature.ts). Writing to it is allowed, as a host keeps things on the game the way the real one does.

/**
 * @param {{ name: string, needs: readonly string[] }} feature
 * @param {object} [values]  what the named names hold
 */
export function standInGame(feature, values = {}) {
  const needs = new Set(feature.needs);
  for (const name of Object.keys(values)) {
    if (!needs.has(name)) throw new Error(`${feature.name}'s stand-in game was given ${name}, which is not in its needs`);
  }
  const target = { ...values };
  return new Proxy(target, {
    get(t, name) {
      if (typeof name === 'symbol' || name === 'then') return undefined; // what JavaScript asks of any object (and await asks of a promise)
      if (needs.has(name) || Object.hasOwn(t, name)) return t[name];
      throw new Error(`${feature.name} read game.${name}, which is not in its needs`);
    },
    has: (t, name) => needs.has(name) || Object.hasOwn(t, name),
  });
}
