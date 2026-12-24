import { describe, it, expect } from 'vitest';
import { HandJob, jobSpec } from '../src/workshop/handJob.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.ts';
import { Spares, DEFAULT_SPARES_PARAMS, fetchText } from '../src/workshop/spares.ts';

// A new part is fetched from the spares shelf before it is fitted by hand (#2189): the step that fits it wants it in your hands.

const shelf = () => new Spares({ ...DEFAULT_SPARES_PARAMS }, () => 0.5);

/** Holds E for `seconds` in frames of 1/60 s, then lets go. */
function hold(h, seconds) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(...h.update(1 / 60));
  out.push(...h.release());
  return out;
}

describe('a new part from the spares shelf (#2189)', () => {
  it('a plug change by hand reaches its fit step with nothing taken off the shelf, and E there with empty hands is refused, saying to fetch one', () => {
    const sp = shelf();
    const h = new HandJob(new BenchJob('plug', DEFAULT_BENCH_PARAMS, sp), jobSpec('farm300', 'plug'));
    h.use(null, 'plugCap');
    h.use('plugSpanner', 'plug');
    hold(h, 1.2);
    expect(h.step.id).toBe('fit');
    expect(sp.count('plug')).toBe(3);
    const events = h.use(null, 'plug');
    expect(h.step.id, 'E with empty hands fits nothing').toBe('fit');
    expect(sp.count('plug'), 'and takes nothing off the shelf').toBe(3);
    const fetch = events.find((e) => e.type === 'fetch');
    expect(fetch?.part).toBe('plug');
    expect(fetchText(sp, 'plug', 1)).toBe('Fetch a new spark plug from the spares shelf');
  });
});
