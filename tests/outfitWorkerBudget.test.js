import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// two girls' changes sharing a frame's budget, and a garment readied before the swap.
workerSuite({ budget: true, readies: true });
