import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the newest of two changes, and a change the page fits when the worker's cannot be made.
workerSuite({ newest: true, page: true });
