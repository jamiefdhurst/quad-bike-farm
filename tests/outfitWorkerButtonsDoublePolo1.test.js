import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// her dungarees kept through steps 0 to 2 of the buttons of her doublePolo.
workerSuite({ buttons: ['doublePolo', 0, 2] });
