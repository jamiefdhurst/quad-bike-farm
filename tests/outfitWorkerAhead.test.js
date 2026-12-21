import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// a change drawn ahead however it ends, and two girls' changes sharing a frame's budget.
workerSuite({ aheadEnds: true, budget: true });
