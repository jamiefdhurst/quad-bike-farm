// Her mouth as she talks (#178): how loud her voice is this moment, read from its audio (companionAudio.js `level`), eased into how far
// her lips part. Pure: the companion feeds it the level each frame and lays the opening on her mouth's `open` channel
// (faceExpression.js), over whatever face she is pulling. Quick to open on a loud syllable, a little slower to close, shut between
// words, and never under a helmet.

export const DEFAULT_MOUTH_TALK_PARAMS = {
  talkGain: 4, // how far her mouth opens per unit of her voice's loudness (RMS) above the floor: a normal line peaks about 0.45
  talkFloor: 0.015, // her voice's loudness under which her mouth stays shut: breath and the tail of a word
  talkMost: 0.7, // the widest talking opens it, as a share of a laugh's opening (a shout reaches it)
  talkOpenSeconds: 0.05, // seconds to open most of the way on a loud syllable
  talkCloseSeconds: 0.12, // and to close, a little slower
  talkTeeth: 0.5, // how much of the upper teeth show while she talks, as a share of the opening
};

export const MOUTH_TALK_PARAM_RANGES = {
  talkGain: [0, 12, 0.1],
  talkFloor: [0, 0.1, 0.001],
  talkMost: [0, 1, 0.05],
  talkOpenSeconds: [0.01, 0.3, 0.01],
  talkCloseSeconds: [0.01, 0.5, 0.01],
  talkTeeth: [0, 1, 0.05],
};

/** The live tuning both girls' mouths share ("Talking mouth", registered by mindsHost.js), as each MouthTalk takes by default. */
export const TALK_PARAMS = { ...DEFAULT_MOUTH_TALK_PARAMS };

/** How far a loudness (RMS, 0 up) asks her mouth to open, 0 to `talkMost`. */
export function talkOpening(level: number, p: Pick<typeof DEFAULT_MOUTH_TALK_PARAMS, 'talkMost' | 'talkFloor' | 'talkGain'> = DEFAULT_MOUTH_TALK_PARAMS): number {
  return Math.max(0, Math.min(p.talkMost, (level - p.talkFloor) * p.talkGain));
}

/**
 * A loudness for a line said by the browser's voice, which can't be read (`t` seconds into it): syllables about four a second,
 * rising and falling over a word, shut between them. Peaks near a recorded line's, so the same gain suits both.
 */
export function syllableLevel(t: number): number {
  const syllable = Math.max(0, Math.sin(2 * Math.PI * 4.2 * t));
  const word = 0.6 + 0.4 * Math.sin(2 * Math.PI * 1.3 * t + 1);
  return 0.13 * syllable * word;
}

/** The talking channels laid over her face's: the wider opening of the two (never past a laugh's), and her teeth with it. */
export function withTalk(ch: Record<string, number | undefined>, open: number, p: Pick<typeof DEFAULT_MOUTH_TALK_PARAMS, 'talkTeeth'> = DEFAULT_MOUTH_TALK_PARAMS, out: Record<string, number | undefined> = {}): Record<string, number | undefined> {
  Object.assign(out, ch);
  out.open = Math.min(1, Math.max(ch.open ?? 0, open));
  out.teeth = Math.max(ch.teeth ?? 0, open * p.talkTeeth);
  return out;
}

export class MouthTalk {
  declare p: typeof DEFAULT_MOUTH_TALK_PARAMS;
  declare open: number;
  declare held: number | null;

  constructor(params: typeof DEFAULT_MOUTH_TALK_PARAMS = TALK_PARAMS) {
    this.p = params;
    this.open = 0;
    this.held = null; // an opening held from the debug panel or the console, to look at; null lets her voice open it
  }

  /** One step: `level` her voice's loudness now; under a helmet her mouth stays shut. Returns the opening, 0 to `talkMost`. */
  update(dt: number, level: number, { helmet = false } = {}): number {
    if (helmet) return (this.open = 0);
    const target = this.held != null ? Math.min(this.p.talkMost, this.held) : talkOpening(level, this.p);
    const seconds = target > this.open ? this.p.talkOpenSeconds : this.p.talkCloseSeconds;
    // Most of the way there in `seconds`, as her face eases (faceExpression.js).
    this.open += (target - this.open) * (1 - Math.exp((-3 * dt) / Math.max(0.005, seconds)));
    if (this.open < 1e-3) this.open = 0;
    return this.open;
  }
}
