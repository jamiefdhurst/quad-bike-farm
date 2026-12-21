// The engine's worklet runs on the audio thread, which can be handed no function, so it is seeded once as its node is made (#1893): the
// voice draws a seed from its own stream and hands it over, and the worklet runs the game's generator, written again inside it.
import { describe, it, expect, afterEach } from 'vitest';
import vm from 'node:vm';
import { readScript } from '../tools/sourceFiles.mjs';
import { createRandom, stream } from '../src/core/random.ts';
import { EngineAudio } from '../src/audio/engineAudio.ts';
import { DEFAULT_AUDIO_PARAMS } from '../src/audio/audioParams.ts';

const take = (random, n = 8) => Array.from({ length: n }, () => random());

function loadWorklet() {
  const sandbox = { sampleRate: 48000, currentFrame: 0, registerProcessor: () => {}, AudioWorkletProcessor: class { constructor() { this.port = { postMessage: () => {} }; } } };
  vm.createContext(sandbox);
  vm.runInContext(`${readScript('src/audio/engineWorklet.ts')}\n;this.EngineProcessor = EngineProcessor;`, sandbox);
  return sandbox;
}

// Anything asked of it is itself, called or not: an audio graph that does nothing, for the voice to wire up.
const anything = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : anything), apply: () => anything, set: () => true });

afterEach(() => { delete globalThis.AudioWorkletNode; });

describe('the engine worklet\'s chances (#1893)', () => {
  it('draws what the game\'s generator draws from the seed it is handed, and others from another', () => {
    const { EngineProcessor } = loadWorklet();
    for (const seed of [0, 1, 7, 4294967295]) expect(take(new EngineProcessor({ processorOptions: { seed } }).random)).toEqual(take(createRandom(seed)));
    expect(take(new EngineProcessor({ processorOptions: { seed: 7 } }).random)).not.toEqual(take(new EngineProcessor({ processorOptions: { seed: 8 } }).random));
  });

  it('starts from a fixed seed when it is handed none, so a render repeats', () => {
    const { EngineProcessor } = loadWorklet();
    expect(take(new EngineProcessor().random)).toEqual(take(createRandom(1)));
  });

  it('is handed a seed from its voice\'s own stream as its node is made', () => {
    const made = [];
    globalThis.AudioWorkletNode = class { constructor(_ctx, name, options) { made.push({ name, options }); return anything; } };
    const ctx = new Proxy({ currentTime: 0, sampleRate: 48000 }, { get: (t, k) => (k in t ? t[k] : () => anything) });
    const hub = { ready: true, ctx, params: { latency: 0.05 }, banks: {}, requestBank: () => Promise.resolve() };
    new EngineAudio(hub, stream(5, 'voice'), { ...DEFAULT_AUDIO_PARAMS }).attach();
    new EngineAudio(hub, stream(6, 'voice'), { ...DEFAULT_AUDIO_PARAMS }).attach();
    expect(made.map((m) => m.name)).toEqual(['engine-processor', 'engine-processor']);
    expect(made.map((m) => m.options.processorOptions.seed)).toEqual([Math.floor(stream(5, 'voice')() * 2 ** 32), Math.floor(stream(6, 'voice')() * 2 ** 32)]);
  });
});
