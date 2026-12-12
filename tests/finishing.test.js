import { describe, expect, it } from 'vitest';
import { FINISHING, finishingStatus } from '../src/start/finishing.js';

describe('what the start card finishes before Ready (#1429)', () => {
  it('says the first step not done, in order', () => {
    expect(finishingStatus(new Set())).toBe(FINISHING[0].say);
    expect(finishingStatus(new Set(['cover']))).toBe(FINISHING[1].say);
    // A later step done early doesn't skip an earlier one still going.
    expect(finishingStatus(new Set(['cover', 'wear']))).toBe(FINISHING[1].say);
  });

  it('says Ready only once every step is done', () => {
    const done = new Set(FINISHING.map((f) => f.key));
    expect(finishingStatus(done)).toBe('Ready');
    done.delete(FINISHING.at(-1).key);
    expect(finishingStatus(done)).not.toBe('Ready');
  });

  it('has a line for each step, none of them "Ready", each key once', () => {
    expect(new Set(FINISHING.map((f) => f.key)).size).toBe(FINISHING.length);
    for (const f of FINISHING) expect(f.say).toMatch(/…$/);
  });
});
