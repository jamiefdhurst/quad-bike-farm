import { poloSuite } from './helpers/poloFitSuite.js';

// Part of the polo tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// its logo, its placket and V, a top under a jumper or a wax jacket, and the polo's opening.
poloSuite({ logo: true, polo: true, under: true, opening: true });
