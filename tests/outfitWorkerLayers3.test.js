import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// steps 4 to 7 of layers on and off over dungarees.
workerSuite({ layers: [4, 7] });
