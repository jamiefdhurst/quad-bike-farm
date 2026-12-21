import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// her dungarees kept through steps 2 to 4 of the buttons of her plaid.
workerSuite({ buttons: ['plaid', 2, 4] });
