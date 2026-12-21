import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// her hood kept, a garment readied before the swap, and a change drawn ahead.
workerSuite({ hood: true, readies: true, ahead: true });
