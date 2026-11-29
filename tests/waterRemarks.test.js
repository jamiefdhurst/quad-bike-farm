import { describe, it, expect } from 'vitest';
import { waterRemark } from '../src/npc/waterRemarks.js';
import { VOICE_LINES } from '../src/npc/voiceLines.js';
import { JESS_LINES } from '../src/npc/jessLines.js';
import { AMY_STREAM_LINES, JESS_STREAM_LINES } from '../src/npc/streamLines.js';

// What the girls say about the water (#248): a frozen pond near you, and the stream's lines held while you're at one.

describe('what she says about the water', () => {
  const pond = { name: "Far Field's pond" };

  it('says the pond is frozen when you come by one, and the stream lines are not said while you are there', () => {
    expect(waterRemark(null, pond)).toBe('pondFrozen');
    expect(waterRemark('up', pond)).toBe('pondFrozen');
    expect(waterRemark('down', pond)).toBe('pondFrozen');
  });

  it('says the stream is up or down away from a frozen pond, and nothing otherwise', () => {
    expect(waterRemark('up', null)).toBe('streamUp');
    expect(waterRemark('down', null)).toBe('streamDown');
    expect(waterRemark(null, null)).toBe(null);
  });

  it('both girls have lines for a frozen pond, and none of the stream lines are about a pond or ice', () => {
    expect(VOICE_LINES.pondFrozen.lines.length).toBeGreaterThan(1);
    expect(JESS_LINES.pondFrozen.length).toBeGreaterThan(1);
    const stream = [...Object.values(AMY_STREAM_LINES).flatMap((l) => l.lines), ...Object.values(JESS_STREAM_LINES).flat()];
    for (const l of stream) expect(l).not.toMatch(/pond|ice|frozen/i);
  });
});
