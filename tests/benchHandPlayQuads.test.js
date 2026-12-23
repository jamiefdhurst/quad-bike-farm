import { REACH_QUADS } from './helpers/partReach.js';
import { playSuite } from './helpers/playByHand.js';

// Every job by hand on every quad and the rusty barn find played to the end by a player's stand-in (#2125, tests/helpers/playByHand.js),
// at the bench and from the open toolbox, the jobs it can't finish held to tests/helpers/handJobStops.js. The other vehicles are in
// tests/benchHandPlayOthers.test.js, as #1878's reach tests split them, so neither file takes long.
playSuite('the quads', REACH_QUADS);
