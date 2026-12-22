import { vi } from 'vitest';
import { shirtCollarSuite } from './helpers/shirtCollar.js';

// A shirt's collar (#1601): Jess, on a shirt and tie and on a buttoned plaid, 0 to 7 undone. The measure is in the helper, Amy's in
// shirtCollar.

const built = [];
vi.mock('../src/npc/collar.ts', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    buildCollar: (...args) => {
      const out = real.buildCollar(...args);
      built.push({ args, out });
      return out;
    },
  };
});

shirtCollarSuite('jess', built);
