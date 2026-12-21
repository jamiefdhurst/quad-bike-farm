import { dungareesSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// a jumper on and off over dungarees no slower than over jeans.
dungareesSuite({ speed: true });
