import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// a jumper taken off kept built and put back on.
workerSuite({ kept: true });
