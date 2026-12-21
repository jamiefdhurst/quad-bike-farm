import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// steps 0 to 4 of a day of changes in the worker.
workerSuite({ day: [0, 4] });
