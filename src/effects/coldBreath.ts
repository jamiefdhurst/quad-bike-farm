// Breath in the cold (#181, was TODO 290). On a cold day a girl's breath shows as a small puff from her mouth when she talks,
// laughs or pants after a jog, and yours now and then at the edge of the view. Pure: when a puff is due and how thick it is;
// effects/breathView.ts draws it with the exhaust's cold vapour (exhaustSmoke.ts) and the wind carries it off.

export const DEFAULT_BREATH_PARAMS = {
  showBelow: 7, // °C: air warmer than this shows no breath at all
  fullBelow: 0, // °C: at or under this a breath shows at its thickest
  talkFloor: 0.02, // her voice's loudness (RMS, as her mouth reads it) over which she is breathing out a word
  talkGap: 0.3, // s: least between two puffs while she talks or laughs
  pantGap: 0.5, // s between breaths while she jogs
  pantAfter: 8, // s she is still puffing after she stops jogging, fading over it
  youGap: 5, // s between your own breaths, on average, standing or riding
  youRunGap: 1.4, // s between them while you run on foot
  youRunSpeed: 3.5, // m/s on foot over which you are running and puffing
  strength: 1, // how thick a puff is, all of them
  puffSize: 0.4, // m across a puff grows to before it is gone
  puffLife: 1.1, // s a puff lasts, about
};

export const BREATH_PARAM_RANGES = {
  showBelow: [0, 15, 0.5],
  fullBelow: [-15, 10, 0.5],
  talkFloor: [0, 0.2, 0.005],
  talkGap: [0.1, 2, 0.05],
  pantGap: [0.2, 2, 0.05],
  pantAfter: [0, 30, 0.5],
  youGap: [1, 15, 0.5],
  youRunGap: [0.5, 5, 0.1],
  youRunSpeed: [1, 8, 0.1],
  strength: [0, 3, 0.05],
  puffSize: [0.1, 1.5, 0.01],
  puffLife: [0.3, 4, 0.05],
};

export type BreathParams = typeof DEFAULT_BREATH_PARAMS;

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** How much a breath shows in air at `temperature` °C: 0 when it is warm enough not to, 1 at `fullBelow` and colder. */
export function breathCold(temperature: number, p: Pick<BreathParams, 'showBelow' | 'fullBelow'> = DEFAULT_BREATH_PARAMS): number {
  return clamp01((p.showBelow - temperature) / Math.max(0.5, p.showBelow - p.fullBelow));
}

/** One person's breathing: a girl's (`girl`) or yours (`you`). Each step returns how thick a puff to show now, 0 for none. */
export class Breath {
  declare p: BreathParams;
  declare random: () => number;
  declare since: number;
  declare pant: number;
  declare gap: number;

  constructor(params: BreathParams = DEFAULT_BREATH_PARAMS, random: () => number = Math.random) {
    this.p = params;
    this.random = random;
    this.since = Infinity; // s since the last breath
    this.pant = 0; // s of puffing left after a jog
    this.gap = params.youGap * (0.8 + 0.4 * random());
  }

  /**
   * A girl: `loudness` her voice's now (companionVoice.js `loudness()`), `laughing` while she laughs, `jogging` while she jogs.
   * Talking or laughing puffs a breath every `talkGap` while her voice lasts; jogging and the seconds after, every `pantGap`.
   */
  girl(dt: number, { temperature, loudness = 0, laughing = false, jogging = false }: { temperature: number, loudness?: number, laughing?: boolean, jogging?: boolean }): number {
    const p = this.p;
    this.since += dt;
    this.pant = jogging ? p.pantAfter : Math.max(0, this.pant - dt);
    const cold = breathCold(temperature, p);
    if (cold <= 0) return 0;
    let k = 0;
    if ((laughing || loudness > p.talkFloor) && this.since >= p.talkGap) k = laughing ? 0.9 : Math.min(1, 0.45 + loudness * 3);
    else if (this.pant > 0 && this.since >= p.pantGap) k = 0.4 + 0.6 * (jogging ? 1 : this.pant / Math.max(0.01, p.pantAfter));
    if (!k) return 0;
    this.since = 0;
    return k * cold * p.strength;
  }

  /** You: a faint breath every `youGap` or so, quicker and fuller while you run on foot at `speed` m/s. */
  you(dt: number, { temperature, speed = 0, onFoot = true }: { temperature: number, speed?: number, onFoot?: boolean }): number {
    const p = this.p;
    this.since += dt;
    const running = onFoot && speed > p.youRunSpeed;
    if (this.since < (running ? p.youRunGap : this.gap)) return 0;
    this.since = 0;
    this.gap = p.youGap * (0.8 + 0.4 * this.random());
    return breathCold(temperature, p) * p.strength * (running ? 0.7 : 0.45);
  }
}
