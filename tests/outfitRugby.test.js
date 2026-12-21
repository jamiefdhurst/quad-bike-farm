import { rugbySuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the rugby shirt's cut, hoops, buttons and mud, and a jumper over it.
rugbySuite({ basics: true, through: [0] });
