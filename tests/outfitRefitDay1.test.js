import { refitDaySuite } from './helpers/outfitCheck.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// steps 0 to 3 of a day of changes on the page.
refitDaySuite([0, 3]);
