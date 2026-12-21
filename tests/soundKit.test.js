import { describe, it, expect } from 'vitest';
import { PlaceBed, WorldCaller, noiseBuffer } from '../src/audio/soundKit.ts';
import { SheepAudio } from '../src/audio/sheepAudio.ts';
import { WildlifeAudio } from '../src/audio/wildlifeAudio.ts';
import { stream } from '../src/core/random.ts';
import { recordingHub } from './helpers/fakeAudioHub.js';

// The sound kit (#1896): a place's bed of looped layers and one-off calls, played from what its heard function says, and the caller every
// creature's call goes out through.

/** A small place: a hum from its well and a wind all round, and a bell from the well now and then. */
const SETTINGS = {
  name: 'the test place',
  quiet: { level: 0, hum: 0, wind: 0 },
  panners: { well: (h) => h.wellAt },
  layers: [
    { name: 'hum', from: 'well', filter: { type: 'lowpass', freq: 200, q: 0.5 }, level: (h, v) => v * h.hum, smooth: 0.5 },
    { name: 'wind', filter: { type: 'bandpass', freq: 1500, q: 2 }, sway: [0.1, 0.5], level: (h, v) => v * h.wind, smooth: (t) => (t > 200 ? 0.1 : 1) },
  ],
  calls: [{ name: 'bell', every: (h) => h.bellEvery ?? Infinity, play: (ctx, t, h, v, bed) => { bed.played = (bed.played ?? 0) + 1; bed.pan('well'); } }],
};
const heard = (s = {}) => ({ level: 1, hum: 0.5, wind: 0.2, wellAt: { x: 3, z: 4 }, ...s });

describe('the sound kit\'s bed (#1896)', () => {
  it('makes nothing until the place is first heard, nor while the sound is paused', () => {
    const f = recordingHub();
    const bed = new PlaceBed(f.hub, stream(1, 'test'), SETTINGS);
    bed.update(null, 0.1);
    bed.update(heard({ level: 0 }), 0.1);
    f.hub.paused = true;
    bed.update(heard(), 0.1);
    expect(f.nodes).toEqual([]);
    f.hub.paused = false;
    bed.update(heard(), 0.1);
    expect(f.nodes.length).toBeGreaterThan(0);
  });

  it('sets each layer\'s level from what is heard and the volume, in order, at its own smoothing, and falls quiet when nothing is', () => {
    const f = recordingHub();
    const bed = new PlaceBed(f.hub, stream(1, 'test'), SETTINGS);
    bed.update(heard(), 0.1);
    expect(f.targets).toEqual([[0.05, 0.5], [0.02, 1]]);
    f.targets.length = 0;
    f.ctx.currentTime = 300;
    bed.update(null, 0.1);
    expect(f.targets).toEqual([[0, 0.5], [0, 0.1]]);
  });

  it('places its panners where the heard function says and plays a layer from its own', () => {
    const f = recordingHub();
    const bed = new PlaceBed(f.hub, stream(1, 'test'), SETTINGS);
    bed.update(heard(), 0.1);
    const well = f.nodes.find((n) => n.kind === 'panner');
    expect(well.events).toContain('positionX.setTargetAtTime(3,100,0.1)');
    expect(well.events).toContain('positionZ.setTargetAtTime(4,100,0.1)');
    const hum = bed.nodes.gains.hum;
    expect(hum.out[0]).toBe(bed.nodes.pans.well);
    expect(bed.nodes.gains.wind.out[0]).toBe(f.hub.master);
  });

  it('plays a call on its own clock: never the first time round, then about as often as it says', () => {
    const f = recordingHub();
    const bed = new PlaceBed(f.hub, stream(1, 'test'), SETTINGS);
    for (let s = 0; s < 1000; s++) {
      f.ctx.currentTime = 100 + s;
      bed.update(heard({ bellEvery: 10 }), 0.1);
    }
    expect(bed.played).toBeGreaterThan(70);
    expect(bed.played).toBeLessThan(130);
    // Not heard, its clock starts again, so it waits its turn when it is.
    bed.update(heard(), 0.1);
    expect(bed.next.bell).toBe(0);
  });

  it('makes one panner a place for one-offs, however many come from there', () => {
    const f = recordingHub();
    const bed = new PlaceBed(f.hub, stream(1, 'test'), SETTINGS);
    bed.update(heard(), 0.1);
    const a = bed.from('gate', { x: 1, z: 1 }, 100);
    expect(bed.from('gate', { x: 2, z: 2 }, 101)).toBe(a);
    expect(() => bed.from('stile', null, 101)).toThrow(/the test place's stile/);
  });

  it('makes noise of the length asked', () => {
    const f = recordingHub();
    expect(noiseBuffer(f.ctx, stream(1, 'test')).data.length).toBe(16000);
    expect(noiseBuffer(f.ctx, stream(1, 'test'), 1).data.length).toBe(8000);
  });
});

describe('the sound kit\'s caller (#1896)', () => {
  it('starts nothing too far off or while the sound is paused, and takes the top off a distant call', () => {
    const f = recordingHub();
    const c = new WorldCaller(f.hub, { within: 100, refDistance: 5, dullPerMetre: 50, dullest: 2000 });
    expect(c.heard(0, 1, 150)).toBe(null);
    f.hub.paused = true;
    expect(c.heard(0, 1, 10)).toBe(null);
    f.hub.paused = false;
    expect(c.heard(0, 1, 40)).toBe(40);
    const near = c.out(0, 1, 10, 10, 0.5);
    const far = c.out(0, 1, 90, 90, 0.5);
    expect(near.node.frequency.value).toBe(8500);
    expect(far.node.frequency.value).toBe(4500);
    expect(c.out(0, 1, 99, 160, 0.5).node.frequency.value).toBe(2000);
    expect(near.panner.refDistance).toBe(5);
  });

  it('is how the sheep\'s bleats and the wildlife\'s calls go out, each with its own reach', () => {
    const f = recordingHub();
    const sheep = new SheepAudio(f.hub, stream(1, 'test'));
    const wild = new WildlifeAudio(f.hub, stream(1, 'test'));
    expect(sheep.caller).toBeInstanceOf(WorldCaller);
    expect(sheep.caller.p).toMatchObject({ within: 130, refDistance: 5, dullPerMetre: 55, dullest: 1800 });
    expect(wild.caller.p).toMatchObject({ within: 120, refDistance: 6, dullPerMetre: 60, dullest: 1500 });
    expect(wild.out(0, 1, 125, 1)).toBe(null);
    const o = wild.out(0, 1, 50, 1);
    expect(o.node.frequency.value).toBe(6000);
    // A bleat with its sound loaded goes out through the caller, at the sheep's pitch.
    sheep.buffer = {};
    sheep.bleat({ x: 0, y: 1, z: 20, pitch: 1.1 });
    const src = f.nodes.findLast((n) => n.kind === 'src');
    expect(src.events).toContain('playbackRate=1.1');
    expect(src.out[0].kind).toBe('filter');
  });
});
