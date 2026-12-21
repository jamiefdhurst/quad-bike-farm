import { dungareesSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// their bib outside an open plaid and a buttoned one.
dungareesSuite({ looks: [1, 2] });
