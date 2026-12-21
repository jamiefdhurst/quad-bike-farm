import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// steps 8 to 11 of a day of changes in the worker.
workerSuite({ day: [8, 11] });
