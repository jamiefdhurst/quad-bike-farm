import { reachOthers } from './helpers/partReach.js';
import { playSuite } from './helpers/playByHand.js';

// Every job by hand on the bikes, the mower, the tractor, the Yak and the cars played to the end by a player's stand-in (#2125): every
// vehicle that isn't a quad, so a new one is in here as it is added. The quads are in tests/benchHandPlayQuads.test.js.
playSuite('every vehicle but the quads', reachOthers());
