// After a Suzuki LT250R Quadracer.
import { REAL_SIZES, realWheels } from './detail/realSizes.ts';

// The Adder's wheels, for its spec and its model (#235). Its plastics are measured in adderDeck.ts, what they stand on is in adderChassis.ts and its
// bars are in adderBars.ts (#2335).

/** Its wheels: as the yellow's (hornetBody.ts `HORNET_WHEELS`) but its own real one's track and tyres. */
export const RACER_WHEELS = { ...realWheels(REAL_SIZES.adder), zFront: 0.62, zRear: -0.62, front: 0.22, rear: 0.29, y: 0.3 };

/** The tyres' outer edges: the widest the wheels reach. */
export const TYRE_OUTER = { front: RACER_WHEELS.x + RACER_WHEELS.front / 2, rear: RACER_WHEELS.x + RACER_WHEELS.rear / 2 };
