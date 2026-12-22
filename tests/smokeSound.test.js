import { describe, it, expect, afterEach } from 'vitest';
import { installSoundWatch, readSoundWatch, soundErrorLines } from '../tools/smokeSound.mjs';

// The smoke test's watch on the sound (#2015): when the browser's audio context fails, the failure says what the run was doing and
// whether the context was running again by the end. A stand-in page and context; no sound is made.
class StandInContext extends EventTarget {
  constructor() {
    super();
    this.state = 'running';
  }
}

const page = () => {
  globalThis.window = { AudioContext: StandInContext };
  installSoundWatch();
  return globalThis.window;
};

afterEach(() => {
  delete globalThis.window;
});

describe("the smoke test's sound watch (#2015)", () => {
  it('names what the run was doing when the error came, and that the context was running again by the end', () => {
    const w = page();
    const ctx = new w.AudioContext();
    w.smokeDoing = 'riding hornet';
    w.smokeGameTime = () => 171.4;
    ctx.state = 'suspended';
    ctx.dispatchEvent(new Event('error'));
    ctx.state = 'running';
    const lines = soundErrorLines(readSoundWatch());
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('riding hornet');
    expect(lines[0]).toContain('171 s of game time');
    expect(lines[0]).toContain('suspended');
    expect(lines[0]).toMatch(/running again by the end/);
  });

  it('says so when the context was not running by the end, and names the loading when no stage had begun', () => {
    const w = page();
    const ctx = new w.AudioContext();
    ctx.state = 'interrupted';
    ctx.dispatchEvent(new Event('error'));
    const [line] = soundErrorLines(readSoundWatch());
    expect(line).toContain('loading');
    expect(line).toMatch(/still interrupted by the end/);
  });

  it('notes nothing when no context failed, so a run with working sound is not failed by it', () => {
    const w = page();
    new w.AudioContext();
    expect(soundErrorLines(readSoundWatch())).toEqual([]);
  });

  it('is still the browser\'s context to the game: one made through the watch is an instance of the real class', () => {
    const w = page();
    expect(new w.AudioContext()).toBeInstanceOf(StandInContext);
  });
});
