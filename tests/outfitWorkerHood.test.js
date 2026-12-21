import { workerSuite } from './helpers/outfitWorker.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// her hood kept, and a change drawn ahead a mesh a frame.
workerSuite({ hood: true, ahead: true });
