import { REACH_QUADS, reachSuite } from './helpers/partReach.js';

// Every part a job by hand is on can be found and pointed at, on every quad and the rusty barn find (#1878): the vehicle's real model at
// the bench and by the open toolbox, measured as #2117's report measures a part (tests/helpers/partReach.js). The other vehicles are in
// tests/handJobReachOthers.test.js, so neither file takes long.
reachSuite('the quads', REACH_QUADS);
