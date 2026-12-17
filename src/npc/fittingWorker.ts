// The worker that fits a girl's body garments off the page (#1641): fitter.js sends her body data once and then each change of clothes, and
// gets back each new mesh's arrays and what changed in the ones kept. The fitting is outfit.js's own (fitBodyRecorded), so what comes
// back is what fitting her on the page would have made, to the bit.

import { makeFittingHandler } from './fitter.ts';
import type { FittingMsg } from './fitter.ts';

const handle = makeFittingHandler();

self.onmessage = ({ data }: MessageEvent<FittingMsg & { n: number }>) => {
  const { n, ...msg } = data;
  self.postMessage({ ...handle(msg), n });
};
