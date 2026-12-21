// Her voice. Spoken lines are recorded offline with a British woman's voice
// (tools/generate_companion_voice.py, into public/audio/companion-voice.*), and
// sighs, hums, laughs and so on are real CC0 recordings (public/audio/companion.*).
// Both play from where her head is. A line with no recording yet falls back to
// the browser's speech synthesis, but only with a voice known to be a woman's.

import { VoiceChunks, bankFiles, chunkOf } from './voiceChunks.ts';
import { liveContext, type SoundHub, type Where } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

// Most natural first. Matched against the start of each voice's name.
const PREFERRED_VOICES = [
  'Google UK English Female',
  'Microsoft Sonia Online',
  'Microsoft Libby Online',
  'Microsoft Maisie Online',
  'Microsoft Hazel',
  'Microsoft Susan',
  'Serena',
  'Kate',
  'Stephanie',
  'Martha',
  'Flo (English (United Kingdom))',
  'Shelley (English (United Kingdom))',
  'Sandy (English (United Kingdom))',
];
// Browsers swap in their default voice (often a man's) when the chosen one
// isn't loaded or a network voice fails, so a voice is set explicitly every
// time and anything not on this list is never used.

export class Speech {
  declare synth: SpeechSynthesis | null;
  declare voice: SpeechSynthesisVoice | null;

  constructor() {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.voice = null;
    if (!this.synth) return;
    this.chooseVoice();
    this.synth.addEventListener?.('voiceschanged', () => this.chooseVoice());
  }

  get available(): boolean {
    return !!this.synth;
  }

  chooseVoice(): void {
    // Only asked with a synth (the constructor returns first without one); JavaScript threw reading null, and this throws the same.
    if (!this.synth) throw new TypeError('no speech synthesis to choose a voice from');
    const voices = this.synth.getVoices();
    if (!voices.length) return;
    // Local voices first: network ones are the ones that fail and fall back.
    let voice: SpeechSynthesisVoice | null | undefined = null;
    for (const local of [true, false]) {
      for (const name of PREFERRED_VOICES) {
        voice = voices.find((v) => v.name.startsWith(name) && v.localService === local);
        if (voice) break;
      }
      if (voice) break;
    }
    if (voice && voice !== this.voice) {
      this.voice = voice;
      console.info(`Browser voice for any unrecorded lines: ${voice.name} (${voice.lang})`);
    }
  }

  /** Speaks a line, cutting off anything she was still saying. Returns false if there's no suitable voice. */
  say(text: string, { volume = 1, rate = 1, pitch = 1 } = {}): boolean {
    if (!this.synth || !this.voice) return false;
    this.synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = this.voice;
    u.lang = this.voice.lang;
    u.volume = Math.min(1, Math.max(0, volume));
    u.rate = rate;
    u.pitch = pitch;
    this.synth.speak(u);
    return true;
  }

  stop(): void {
    this.synth?.cancel();
  }

  /** Rough length of a spoken line, for captions and spacing. */
  static duration(text: string, rate = 1): number {
    return (0.5 + text.split(/\s+/).length * 0.36) / rate;
  }
}

/** A clip of a bank: where it starts in its file and how long it runs, and for a spoken line which file it is in. */
interface Clip { start: number; dur: number; file?: number }

/** What is playing now, and the nodes it plays through. */
interface ActiveClip {
  source: AudioBufferSourceNode;
  gain: GainNode;
  volume: number;
  panner: PannerNode;
  muffle: BiquadFilterNode;
  send: GainNode;
  analyser: AnalyserNode;
}

/** The hub as her voice reads it: the barn's echo, when there is one. */
export interface VoiceHub extends SoundHub { reverb?: AudioNode | null }

export class CompanionSounds {
  declare hub: VoiceHub;
  declare voiceBank: string;
  declare rate: number;
  declare banks: {
    sounds?: { buffer: AudioBuffer, clips: Record<string, Clip[] | undefined> };
    voice?: { clips: Record<string, Clip | undefined>, chunks: VoiceChunks<AudioBuffer> };
  };
  declare loading: Promise<unknown> | null;
  declare active: ActiveClip | null;
  declare wobble: { cents: number, gain: number };
  declare room: { cutoff: number, send: number };
  declare waiting?: object | null;
  declare lastPosition?: Where;
  declare levelBuf?: Float32Array<ArrayBuffer>;

  /** `voiceBank` is her recorded lines (public/audio/<voiceBank>.json); `rate` plays her sighs and laughs a shade faster and higher. */
  constructor(hub: VoiceHub, { voiceBank = 'companion-voice', rate = 1 } = {}) {
    this.hub = hub;
    this.voiceBank = voiceBank;
    this.rate = rate;
    this.banks = {}; // 'sounds' (sighs, hums...) and 'voice' (spoken lines by text): { buffer, clips }
    this.loading = null;
    this.active = null; // { source, gain, volume, panner }
    this.wobble = { cents: 0, gain: 1 }; // her seat's shake on her voice (npc/voiceWobble.ts), applied to whatever is playing
    this.room = { cutoff: 20000, send: 0 }; // her helmet's muffle and the barn's ring on her voice (npc/voiceRoom.ts), applied likewise
  }

  /** Her voice muffled by her helmet and rung by the barn: a lowpass in Hz and the level sent into the barn's echo, for the line playing now and the next. */
  setRoom(cutoff: number, send: number): void {
    this.room.cutoff = cutoff;
    this.room.send = send;
    const a = this.active;
    if (!a) return;
    const t = liveContext(this.hub).currentTime;
    a.muffle.frequency.setTargetAtTime(cutoff, t, 0.05);
    a.send.gain.setTargetAtTime(send, t, 0.12);
  }

  /** Her voice shaken by the seat: detune and a volume multiplier for the line playing now and the next. */
  setWobble(cents: number, gain: number): void {
    this.wobble.cents = cents;
    this.wobble.gain = gain;
    const a = this.active;
    if (!a) return;
    const t = liveContext(this.hub).currentTime;
    a.source.detune.setTargetAtTime(cents, t, 0.008); // quick enough for a fine buzz, smooth enough not to click
    a.gain.gain.setTargetAtTime(a.volume * gain, t, 0.008);
  }

  /**
   * Loads both banks once the audio context exists: her sighs and laughs decoded whole (one small file), and her recorded lines
   * fetched and decoded a file at a time, only when a line in it is first said (voiceChunks.ts).
   */
  ensure(): void {
    const ctx = this.hub.ctx;
    if (!ctx || this.loading) return;
    const base = import.meta.env?.BASE_URL ?? '/';
    // The banks are the game's own files, written by its tools: read as they are.
    const fetchBank = <Bank>(file: string): Promise<Bank> => fetch(`${base}audio/${file}.json`).then((r) => r.json());
    const sounds = fetchBank<{ file: string, clips: Record<string, Clip[] | undefined> }>('companion').then(async (bank) => {
      const data = await (await fetch(base + bank.file)).arrayBuffer();
      this.banks.sounds = { buffer: await ctx.decodeAudioData(data), clips: bank.clips };
    });
    const voice = fetchBank<{ file?: string, files?: string[], clips: Record<string, Clip | undefined> }>(this.voiceBank).then(async (bank) => {
      // A file is fetched the first time a line in it is wanted (about half a megabyte), then kept; a long game hears only some of them.
      const files = bankFiles(bank);
      const bytes = new Map<number, Promise<ArrayBuffer>>();
      const fetched = (i: number): Promise<ArrayBuffer> => {
        let got = bytes.get(i);
        if (!got) {
          got = fetch(base + files[i]).then((r) => r.arrayBuffer()).catch((e: unknown) => (bytes.delete(i), Promise.reject(e)));
          bytes.set(i, got);
        }
        return got;
      };
      // decodeAudioData takes the bytes it's given, so each decode gets a copy and the download is kept for next time.
      const chunks = new VoiceChunks<AudioBuffer>(files.length, async (i) => ctx.decodeAudioData((await fetched(i)).slice(0)));
      this.banks.voice = { clips: bank.clips, chunks };
    });
    const report = (name: string) => (err: unknown): void => console.error(`Companion ${name} failed to load`, err);
    this.loading = Promise.all([sounds.catch(report('sounds')), voice.catch(report('voice'))]);
  }

  /** Plays a random sound of a kind (sigh, hum...); returns its length in seconds, or 0. */
  play(kind: string, position: Where, volume = 1, { rolloff = 1.2 } = {}, random: Random): number {
    const sounds = this.banks.sounds;
    const list = sounds?.clips[kind];
    if (!sounds || !list?.length) return 0;
    return this.start(sounds.buffer, list[Math.floor(random() * list.length)], position, volume, rolloff, this.rate);
  }

  /**
   * Says a recorded line; returns its length in seconds, or 0 if it hasn't been recorded. If its file isn't decoded yet it starts as
   * soon as it is (a few hundredths of a second), unless she's been stopped or has said something else meanwhile.
   */
  say(text: string, position: Where, volume = 1, { rolloff = 1.2 } = {}): number {
    const voice = this.banks.voice;
    const clip = voice?.clips[text];
    if (!voice || !clip) return 0;
    const i = chunkOf(clip);
    const buffer = voice.chunks.ready(i);
    if (buffer) return this.start(buffer, clip, position, volume, rolloff);
    this.stop();
    const token = (this.waiting = {});
    voice.chunks.get(i).then(
      (buf) => {
        if (this.waiting === token) this.start(buf, clip, this.lastPosition ?? position, volume, rolloff);
      },
      (err: unknown) => console.error('Companion voice failed to decode', err),
    );
    return clip.dur;
  }

  /** `rolloff` is how fast it fades with distance: lower carries further, as a shout does. */
  start(buffer: AudioBuffer, clip: Clip, position: Where, volume: number, rolloff = 1.2, rate = 1): number {
    const hub = this.hub;
    if (!hub.master) return 0;
    const ctx = liveContext(hub);
    this.stop();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = volume * this.wobble.gain;
    source.detune.value = this.wobble.cents;
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.5;
    panner.rolloffFactor = rolloff;
    const muffle = ctx.createBiquadFilter(); // her helmet over her voice
    muffle.type = 'lowpass';
    muffle.frequency.value = this.room.cutoff;
    muffle.Q.value = 0.7;
    const send = ctx.createGain(); // into the barn's echo, as the engines do (propagation.ts)
    send.gain.value = this.room.send;
    // How loud she is this moment, read after her volume so a raised voice or a shout reads louder (her mouth, npc/mouthTalk.ts).
    // In the chain rather than hung off it, so it is always pulled.
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024; // about 21 ms at 48 kHz: a syllable's loudness, not a waveform's
    source.connect(gain).connect(analyser).connect(muffle).connect(panner).connect(hub.master);
    muffle.connect(send);
    if (hub.reverb) send.connect(hub.reverb);
    this.active = { source, gain, volume, panner, muffle, send, analyser };
    this.setPosition(position);
    source.start(0, clip.start, clip.dur); // in seconds of the recording, whatever the rate
    source.onended = () => {
      if (this.active?.source === source) this.active = null;
    };
    return clip.dur / rate;
  }

  /** How loud what she is saying is this moment (RMS of the last 21 ms, after her volume), 0 when nothing is playing. */
  level(): number {
    const an = this.active?.analyser;
    if (!an) return 0;
    const buf = (this.levelBuf ??= new Float32Array(an.fftSize));
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / buf.length);
  }

  /** Keeps a playing clip coming from her head as she moves. */
  setPosition(p: Where): void {
    this.lastPosition = p;
    const pn = this.active?.panner;
    if (!pn) return;
    const t = liveContext(this.hub).currentTime;
    pn.positionX.setValueAtTime(p.x, t);
    pn.positionY.setValueAtTime(p.y, t);
    pn.positionZ.setValueAtTime(p.z, t);
  }

  stop(): void {
    this.waiting = null; // a line still waiting for its file to decode won't start
    if (!this.active) return;
    try {
      this.active.source.stop();
    } catch {
      // already stopped
    }
    this.active = null;
  }
}
