import { describe, it, expect } from 'vitest';
import { AnimalAudio } from '../src/audio/animalAudio.ts';
import { recordingHub } from './helpers/fakeAudioHub.js';
import { createRandom } from '../src/core/random.ts';

// The pig's voices (#1398): a grunt, a snort and a snuffle, each played from where she stands, short, in a pig's pitch, and with their variety
// from her own stream. Made on a stand-in hub that makes no sound; how they sound is for the walk.

const never = () => {
  throw new Error('the pig\'s sounds drew from the hens\' stream');
};
const pig = { x: 3, z: 4 };
const play = (sound, at = pig) => {
  const rec = recordingHub(100);
  const audio = new AnimalAudio(rec.hub, never, createRandom(7));
  audio[sound](at);
  return rec;
};
/** When each node starts and stops, in seconds from now. */
const times = (rec, kind) => rec.nodes.filter((n) => n.kind === kind).map((n) => {
  const at = (re) => Number(n.events.find((e) => re.test(e))?.match(/\(([-\d.e]+)/)?.[1]);
  return { start: at(/^start\(/) - 100, stop: at(/^stop\(/) - 100 };
});

describe('the pig\'s voices (#1398)', () => {
  for (const [sound, longest] of [['grunt', 1.3], ['snort', 0.7], ['snuffle', 1]]) {
    it(`plays a ${sound} from where she stands, short, every part stopped, drawing only on her own stream`, () => {
      const rec = play(sound);
      const panners = rec.nodes.filter((n) => n.kind === 'panner');
      expect(panners).toHaveLength(1);
      expect(panners[0].events.filter((e) => e.startsWith('position'))).toEqual(['positionX=3', expect.stringMatching(/^positionY=/), 'positionZ=4']);
      const parts = [...times(rec, 'osc'), ...times(rec, 'src')];
      expect(parts.length).toBeGreaterThan(0);
      for (const p of parts) {
        expect(p.start).toBeGreaterThanOrEqual(0);
        expect(p.stop).toBeGreaterThan(p.start);
        expect(p.stop).toBeLessThanOrEqual(longest);
      }
    });
  }

  it('grunts low, in a pig\'s pitch, with a creak through it', () => {
    const rec = play('grunt');
    const starts = rec.nodes.filter((n) => n.kind === 'osc').map((n) => Number(n.events.find((e) => e.startsWith('frequency.setValueAtTime'))?.match(/\(([\d.]+)/)?.[1]));
    const voice = starts.filter((f) => f > 60);
    const creak = starts.filter((f) => f <= 60);
    expect(voice.length).toBeGreaterThan(0);
    for (const f of voice) {
      expect(f).toBeGreaterThan(90);
      expect(f).toBeLessThan(180);
    }
    expect(creak.length).toBe(voice.length);
  });

  it('snuffles in several quick sniffs, and snorts in one or two', () => {
    expect(times(play('snuffle'), 'src').length).toBeGreaterThanOrEqual(3);
    const snorts = times(play('snort'), 'src').length;
    expect(snorts).toBeGreaterThanOrEqual(1);
    expect(snorts).toBeLessThanOrEqual(2);
  });

  it('makes nothing from beyond earshot', () => {
    for (const sound of ['grunt', 'snort', 'snuffle']) expect(play(sound, { x: 500, z: 0 }).nodes).toHaveLength(0);
  });
});
