import { describe, it, expect } from 'vitest';
import { AudioHub } from '../src/audio/engineAudio.ts';
import { chances } from '../src/core/random.ts';

const fakeCtx = (state) => ({ state, suspended: 0, resumed: 0, suspend() { this.suspended++; this.state = 'suspended'; }, resume() { this.resumed++; this.state = 'running'; } });

describe('AudioHub pausing', () => {
  it('does not suspend the sound again while the card the click unlocked it from is still up', () => {
    const hub = new AudioHub(chances(1, 'test'));
    hub.ctx = fakeCtx('suspended');
    hub.unlock();
    expect(hub.ctx.state).toBe('running');
    hub.setPaused(true); // next frame: the card is still up, waiting for the pointer lock
    expect(hub.ctx.suspended).toBe(0);
    hub.setPaused(false); // locked: the game begins
    expect(hub.ctx.state).toBe('running');
  });

  it('suspends for a pause once the game has been played, and resumes after', () => {
    const hub = new AudioHub(chances(1, 'test'));
    hub.ctx = fakeCtx('running');
    hub.setPaused(false);
    hub.setPaused(true);
    expect(hub.ctx.state).toBe('suspended');
    hub.setPaused(false);
    expect(hub.ctx.state).toBe('running');
  });
});

describe('AudioHub levels at the start of play (#1429)', () => {
  const param = () => ({ set: [], eased: [], setValueAtTime(v) { this.set.push(v); }, setTargetAtTime(v) { this.eased.push(v); } });
  const listener = () => ({
    position: { x: 0, y: 0, z: 0, clone() { return { ...this }; } },
    up: { clone: () => ({ applyQuaternion: () => ({ x: 0, y: 1, z: 0 }) }) },
    quaternion: {},
    getWorldDirection: (v) => Object.assign(v, { x: 0, y: 0, z: -1 }),
  });

  it('sets the master and the wind at their level on the first update, then eases them', () => {
    const hub = new AudioHub(chances(1, 'test'));
    Object.assign(hub, {
      ready: true,
      ctx: { state: 'running', currentTime: 0, listener: { setPosition() {}, setOrientation() {} } },
      master: { gain: param() },
      windGain: { gain: param() },
      windFilter: { frequency: param() },
      windPhase: 0,
    });
    hub.params.muted = false;
    hub.update(0.016, listener());
    expect(hub.master.gain.set).toHaveLength(1);
    expect(hub.windGain.gain.set).toHaveLength(1);
    expect(hub.windGain.gain.set[0]).toBeGreaterThan(0);
    expect(hub.master.gain.eased).toHaveLength(0);
    hub.update(0.016, listener());
    expect(hub.master.gain.eased).toHaveLength(1);
    expect(hub.windGain.gain.eased).toHaveLength(1);
    expect(hub.windGain.gain.set).toHaveLength(1);
  });
});
