import { pillionSeatSuite } from './helpers/pillionSeatSuite.js';

// The other figures, in the closest bottoms and the loosest, sat the ways that differ most (in a file of its own, to run beside the first).
const SITS = ['sat', 'leant into a left turn', 'nobody in front', 'side-saddle to her left', 'side-saddle to her right'];
for (const figure of ['medium', 'large', 'huge']) pillionSeatSuite(figure, ['leggings', 'shorts'], SITS);
