import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// a jumper on over her polo, and what she is fitted in in the worker.
workerSuite({ jumper: true, garments: true });
