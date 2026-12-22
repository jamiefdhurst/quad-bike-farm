import { radiatorSuite } from './helpers/overheat.js';

// Each radiator revved hard standing still (#860): the Tor, the Crag and the Hartley. The tests are in the helper.
radiatorSuite(['Tor', 'Crag', 'Hartley']);
