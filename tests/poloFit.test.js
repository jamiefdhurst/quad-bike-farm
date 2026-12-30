import { FIGURE_NAMES } from '../src/npc/figures.ts';
import { poloSuite } from './helpers/poloFitSuite.js';

// Part of the polo tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// its logo, and its placket and V at each of the console's figures (#2302).
poloSuite({ logo: true });
for (const figure of FIGURE_NAMES) poloSuite({ polo: true, figure });
