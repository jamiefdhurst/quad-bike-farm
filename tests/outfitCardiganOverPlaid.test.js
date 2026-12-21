import { cardiganSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the cardigan outside the top under it, look 2 of the six.
cardiganSuite({ looks: [2] });
