import { reachOthers, reachSuite } from './helpers/partReach.js';

// Every part a job by hand is on can be found and pointed at, on the bikes, the mower, the tractor, the Yak and the cars (#1878): every
// vehicle that isn't a quad, so a new one is in here as it is added. The quads are in tests/handJobReachQuads.test.js.
reachSuite('every vehicle but the quads', reachOthers());
