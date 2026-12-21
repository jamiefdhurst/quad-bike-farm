import { cardiganSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the collar under the cardigan laid out over its V, on Jess.
cardiganSuite({ collar: ['jess'] });
