// After a Yamaha YFS200 Blaster.
// The yellow quad's wheels, which the physics takes. What the rest of it is made of was measured from photos (#2334) and is in hornetDeck.ts,
// hornetChassis.ts and hornetBars.ts. Pure numbers, so a test can check them.

import { REAL_SIZES, realWheels } from './detail/realSizes.ts';

/**
 * The wheel centres and the tyres, as the model builds them, for what must stay inside what. Its own track and tyres, the real one's
 * (#235): narrower than the shared quads' and on smaller tyres. The spec carries them (quadSpecs.js `wheels`) to the physics. `y` is where the
 * body's arches are swept from, the shared wheel's centre: the smaller tyre's mount comes down instead, so the body rides at the same height.
 */
export const HORNET_WHEELS = { ...realWheels(REAL_SIZES.hornet), zFront: 0.62, zRear: -0.62, front: 0.22, rear: 0.29, y: 0.3 };

/** The tyres' outer edges: the widest the quad is. */
export const TYRE_OUTER = { front: HORNET_WHEELS.x + HORNET_WHEELS.front / 2, rear: HORNET_WHEELS.x + HORNET_WHEELS.rear / 2 };
