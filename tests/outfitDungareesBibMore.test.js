import { dungareesSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// their bib outside two polos and a rugby shirt.
dungareesSuite({ looks: [3, 4] });
