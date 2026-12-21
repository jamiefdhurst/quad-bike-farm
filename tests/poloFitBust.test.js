import { poloSuite } from './helpers/poloFitSuite.js';

// Part of the polo tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// every top over her bust, and her reshaped with her hair tied back.
poloSuite({ bust: true, reshape: true });
