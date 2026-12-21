import { cardiganSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the cardigan not coming through the layer over it, case 3 of the four.
cardiganSuite({ under: [3] });
