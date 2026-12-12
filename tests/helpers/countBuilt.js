// Counts the geometries, materials and textures made while `fn` runs, as the smoke test's play part counts them in the page
// (tools/builtInPlay.mjs, #1787): three.js sets `isBufferGeometry`, `isMaterial` or `isTexture` in each constructor, so a setter on
// Object.prototype sees every one made. Returns the kinds made, in order.

const KINDS = ['isBufferGeometry', 'isMaterial', 'isTexture'];

export function countBuilt(fn) {
  const made = [];
  for (const k of KINDS) {
    Object.defineProperty(Object.prototype, k, {
      configurable: true,
      set(v) {
        made.push(k);
        Object.defineProperty(this, k, { value: v, writable: true, configurable: true, enumerable: true });
      },
    });
  }
  try {
    fn();
  } finally {
    for (const k of KINDS) delete Object.prototype[k];
  }
  return made;
}
