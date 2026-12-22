import { describe, it, expect } from 'vitest';
import { SoundFailure, SOUND_STOPPED, RESUME_WAIT_S } from '../src/audio/soundFailure.ts';

// When the browser's sound fails mid-game (#2015): a stand-in context fires its own error, as Chrome's does when the audio device or the
// renderer fails. No sound is made: nothing here is a real context.
class StandInContext extends EventTarget {
  constructor({ resumes = true } = {}) {
    super();
    this.state = 'running';
    this.resumes = resumes;
    this.resumeAsked = 0;
  }
  resume() {
    this.resumeAsked++;
    if (!this.resumes) return Promise.reject(new Error('the device is gone'));
    this.state = 'running';
    return Promise.resolve();
  }
  /** The renderer fails: the context stops and says so. */
  fail(state = 'suspended') {
    this.state = state;
    this.dispatchEvent(new Event('error'));
  }
}

const watch = (ctx, pause = { on: false }) => {
  const logged = [];
  const told = [];
  const failure = new SoundFailure(ctx, {
    describe: () => 'seed 1234, farm 5678',
    tell: (text) => told.push(text),
    paused: () => pause.on,
    warn: (line) => logged.push(line),
  });
  return { failure, logged, told };
};

const flush = () => new Promise((ok) => queueMicrotask(ok));

describe('the sound failing mid-game (#2015)', () => {
  it("logs one line with the context's state and the game's seeds, and asks it to resume", () => {
    const ctx = new StandInContext();
    const { logged } = watch(ctx);
    ctx.fail('suspended');
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('suspended');
    expect(logged[0]).toContain('seed 1234, farm 5678');
    expect(ctx.resumeAsked).toBe(1);
  });

  it('says nothing to the player when the resume brings it back', async () => {
    const ctx = new StandInContext();
    const { failure, told } = watch(ctx);
    ctx.fail();
    await flush();
    for (let t = 0; t < RESUME_WAIT_S * 2; t += 0.1) failure.update(0.1);
    expect(ctx.state).toBe('running');
    expect(told).toEqual([]);
  });

  it("tells the player once that the sound has stopped and reloading brings it back, when it can't be resumed", async () => {
    const ctx = new StandInContext({ resumes: false });
    const { failure, told, logged } = watch(ctx);
    ctx.fail();
    await flush();
    await flush();
    for (let t = 0; t < RESUME_WAIT_S * 2; t += 0.1) failure.update(0.1);
    ctx.fail(); // and again: the player has been told already
    await flush();
    await flush();
    for (let t = 0; t < RESUME_WAIT_S * 2; t += 0.1) failure.update(0.1);
    expect(told).toEqual([SOUND_STOPPED]);
    expect(SOUND_STOPPED).toMatch(/sound has stopped/i);
    expect(SOUND_STOPPED).toMatch(/reload/i);
    expect(logged).toHaveLength(2);
    expect(ctx.resumeAsked).toBe(2);
  });

  it('tells the player when a resume never settles and the context is still not running a few game seconds on', () => {
    const ctx = new StandInContext();
    ctx.resume = () => {
      ctx.resumeAsked++;
      return new Promise(() => {}); // a lost device: the promise never settles
    };
    const { failure, told } = watch(ctx);
    ctx.fail();
    failure.update(RESUME_WAIT_S - 0.5);
    expect(told).toEqual([]);
    failure.update(1);
    expect(told).toEqual([SOUND_STOPPED]);
  });

  it('leaves the resume to the unpause while the game is paused, waits no time then, and asks it once unpaused', async () => {
    const ctx = new StandInContext({ resumes: false });
    const pause = { on: true };
    const { failure, told, logged } = watch(ctx, pause);
    ctx.fail();
    for (let t = 0; t < RESUME_WAIT_S * 2; t += 0.1) failure.update(0.1);
    expect(ctx.resumeAsked).toBe(0);
    expect(told).toEqual([]);
    expect(logged[0]).toContain('once the game is unpaused');
    pause.on = false;
    failure.update(0.1);
    expect(ctx.resumeAsked).toBe(1);
    await flush();
    await flush();
    expect(told).toEqual([SOUND_STOPPED]);
  });
});
