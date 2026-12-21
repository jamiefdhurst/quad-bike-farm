import { rugbySuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the rugby shirt not coming through the wax jacket over it.
rugbySuite({ through: [1] });
