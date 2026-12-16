// Her recorded lines come in files of about a minute each (tools/generate_companion_voice.py). A file is downloaded and decoded only when a line in
// it is first wanted, and only the few used most recently are kept decoded: the whole bank
// decoded at once was about a gigabyte of memory per girl. Pure: decoding is passed in, so this is tested without Web Audio.

export const VOICE_CHUNKS_KEPT = 6; // decoded files kept per girl (about 11 MB each at 48 kHz)

/** Which file a clip is in. Banks from before the split have one file and clips with no `file`. */
export const chunkOf = (clip: { file?: number }): number => clip.file ?? 0;

/** The bank's file list, old single-file banks included. */
export const bankFiles = (bank: { files?: string[], file?: string }): string[] => bank.files ?? (bank.file ? [bank.file] : []);

export class VoiceChunks<Decoded> {
  declare count: number;
  declare decode: (i: number) => Decoded | PromiseLike<Decoded>;
  declare kept: number;
  declare decoded: Map<number, Decoded>;
  declare pending: Map<number, Promise<Decoded>>;

  /** `decode(i)` returns a promise of file i decoded; `kept` is how many decoded files to hold on to. */
  constructor(count: number, decode: (i: number) => Decoded | PromiseLike<Decoded>, kept = VOICE_CHUNKS_KEPT) {
    this.count = count;
    this.decode = decode;
    this.kept = kept;
    this.decoded = new Map(); // file index -> decoded buffer, oldest use first
    this.pending = new Map(); // file index -> promise, while it decodes
  }

  /** The decoded file now if it's ready (and marks it just used), otherwise null. */
  ready(i: number): Decoded | null {
    const buf = this.decoded.get(i);
    if (!buf) return null;
    this.decoded.delete(i);
    this.decoded.set(i, buf);
    return buf;
  }

  /** A promise of the decoded file, starting the decode if it isn't under way. */
  get(i: number): Promise<Decoded> {
    const now = this.ready(i);
    if (now) return Promise.resolve(now);
    let job = this.pending.get(i);
    if (!job) {
      job = Promise.resolve(this.decode(i)).then((buf) => {
        this.pending.delete(i);
        this.decoded.set(i, buf);
        for (const oldest of this.decoded.keys()) {
          if (this.decoded.size <= this.kept) break;
          this.decoded.delete(oldest);
        }
        return buf;
      }, (err: unknown) => {
        this.pending.delete(i);
        throw err;
      });
      this.pending.set(i, job);
    }
    return job;
  }
}
