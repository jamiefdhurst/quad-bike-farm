import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// steps 2 to 5 of layers on and off over dungarees.
workerSuite({ layers: [2, 5] });
