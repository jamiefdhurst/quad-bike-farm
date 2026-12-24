import { beforeAll, describe, expect, it } from 'vitest';
import { normalisePrompt } from '../src/interaction/prompt.ts';
import { vehiclesFor } from './helpers/partReach.js';
import { frame, playStandIn, readGuide, readyFor, settle, takeTool } from './helpers/playByHand.js';

// What the HUD asks of a part the frame its job by hand ends (#2202). E held past the window on a job's last step ends the job inside the
// hold (game.ts: `focused.hold(dt)`), and the HUD then asks the same focused part for its prompt that frame (hud/hudFeature.ts), before the
// interaction looks again. The prompt threw "the job by hand is missing"; the frame guard caught it and the frame's prompt was lost.

const FRAME = 1 / 20;
let built;
beforeAll(async () => {
  [built] = await vehiclesFor(['farm300']);
});

/** The Farm 300 at the bench with "Clean the carb" begun by hand and moved on to its last step, the float bowl's screws, the screwdriver in your hands. */
function onLastStep() {
  const s = playStandIn(built);
  readyFor(s, 'carb');
  s.bench.unit = s.unit;
  s.bench.job = null;
  s.bench.begin('carb');
  if (s.bench.unit) s.bench.close();
  settle(s, 0.6);
  for (let n = 0; n < 12 && s.host.hand?.step?.id !== 'tight'; n++) s.host.debugStep();
  const job = s.host.hand.job;
  expect(job.index).toBe(job.def.steps.length - 1); // the last step
  expect(job.limitSeconds).toBeGreaterThan(job.needSeconds); // a hold with a window
  const g = readGuide(s);
  if (g.tool) expect(takeTool(s, g.tool)).toBeNull();
  frame(s);
  return s;
}

describe('a part asked for its prompt the frame its job by hand ended in a hold (#2202)', () => {
  it('held past the last step\'s window through the part: the prompt that frame is nothing to show, and nothing else it is asked throws', () => {
    const s = onLastStep();
    const item = s.itemFor('floatBowl');
    s.keys.add('KeyE');
    item.interact();
    let ended = false;
    for (let t = 0; t < 10 && !ended; t += FRAME) {
      item.hold(FRAME); // as the game holds the focused part, before the HUD's frame
      ended = !s.host.hand;
      if (!ended) frame(s);
    }
    expect(ended).toBe(true); // the job ended inside the hold, past the window
    // The HUD's frame, the same frame: the focused part's prompt, then the line under the crosshair and the meter.
    expect(() => item.prompt()).not.toThrow();
    expect(normalisePrompt(item.prompt())).toBeNull();
    expect(s.host.status()).toBeNull();
    expect(s.host.meter()).toMatchObject({ zone: 'over' }); // the moment past the window stays (#2187)
    // And what the interaction asks of it when it looks again.
    expect(item.isAvailable()).toBe(false);
    expect(() => [item.range(), item.cone(), item.coneFirst()]).not.toThrow();
    expect(item.hold(FRAME)).toBe(false);
    expect(() => item.interact()).not.toThrow();
    frame(s); // and the next frame runs as ever
    expect(s.host.hand).toBeNull();
  });
});
