import { expect, it } from 'vitest';
import { SWAPS, swapSuite, swapsFor } from './helpers/swapShaders.js';

swapSuite(1, 3);

it('deals every look to one of the three files', () => {
  expect([1, 2, 3].flatMap((n) => swapsFor(n, 3)).sort((a, b) => a - b)).toEqual([...SWAPS].sort((a, b) => a - b));
});
