// Decides whether she says something and what, so she talks now and then but
// doesn't babble or repeat herself. Pure logic.

/** A situation's lines: how long before she says one again, the lines, whether they are shouted, and what her hands do with them. */
export interface LineEntry { cooldown?: number, lines: Line[], shout?: boolean, gesture?: string }

/** A line she says, or one of her recorded sounds (a laugh, a sigh). */
export type Line = string | { sound: string };

export class Chatter {
  declare lines: Record<string, LineEntry | undefined>;
  declare random: () => number;
  declare minGap: number;
  declare chattiness: number;
  declare time: number;
  declare quietUntil: number;
  declare speakingUntil: number;
  declare cooldownUntil: Record<string, number>;
  declare recent: Record<string, number[]>;
  declare lastSpoke: number | undefined;

  /**
   * @param lines   VOICE_LINES: { situation: { cooldown, lines } }
   * @param opts.random
   * @param opts.minGap       seconds of quiet after she speaks before she'll speak unprompted again
   * @param opts.chattiness   1 is normal; 2 talks about twice as often, 0 never unprompted
   */
  constructor(
    lines: Record<string, LineEntry | undefined>,
    { random, minGap = 6, chattiness = 1 }: { random: () => number, minGap?: number, chattiness?: number },
  ) {
    this.lines = lines;
    this.random = random;
    this.minGap = minGap;
    this.chattiness = chattiness;
    this.time = 0;
    this.quietUntil = 0;
    this.speakingUntil = 0;
    this.cooldownUntil = {};
    this.recent = {}; // last few picks per situation, to avoid repeats
  }

  update(dt: number): void {
    this.time += dt;
  }

  /** Seconds since she last spoke, or Infinity. */
  get sinceSpoke(): number {
    return this.lastSpoke === undefined ? Infinity : this.time - this.lastSpoke;
  }

  /**
   * A line for this situation, or null if she'd rather not right now.
   * `force` (answering you) ignores the quiet gap and the situation's cooldown.
   * `urgent` (a reaction to something that just happened) skips the quiet gap
   * but still waits for her to finish what she's saying.
   * `chance` is how likely she is to bother.
   */
  pick(situation: string, { force = false, urgent = false, chance = 1 }: { force?: boolean, urgent?: boolean, chance?: number } = {}): Line | null {
    const entry = this.lines[situation];
    if (!entry?.lines.length) return null;
    if (!force) {
      if (this.chattiness <= 0) return null;
      if (this.time < (urgent ? this.speakingUntil : this.quietUntil)) return null;
      if (this.time < (this.cooldownUntil[situation] ?? 0)) return null;
      if (this.random() >= chance) return null;
    }
    const list = entry.lines;
    const recent = (this.recent[situation] ??= []);
    const fresh = list.map((_, i) => i).filter((i) => !recent.includes(i));
    const options = fresh.length ? fresh : list.map((_, i) => i);
    const index = options[Math.floor(this.random() * options.length)];
    recent.push(index);
    // Remember about half of the list, so a line can't come round again too soon.
    while (recent.length > Math.floor(list.length / 2)) recent.shift();

    this.lastSpoke = this.time;
    this.cooldownUntil[situation] = this.time + (entry.cooldown ?? 0) / Math.max(0.1, this.chattiness);
    this.quietUntil = this.time + this.minGap / Math.max(0.1, this.chattiness);
    return list[index];
  }

  /**
   * Why an urgent `situation` can't be said now, for a readout: her talk turned off, a line of hers still playing, or this one said too lately,
   * with the seconds left of it. Null if nothing here stops it.
   */
  whyNot(situation: string): { why: 'off' | 'mid-line' | 'cooling', left: number } | null {
    if (this.chattiness <= 0) return { why: 'off', left: 0 };
    if (this.time < this.speakingUntil) return { why: 'mid-line', left: this.speakingUntil - this.time };
    const left = (this.cooldownUntil[situation] ?? 0) - this.time;
    return left > 0 ? { why: 'cooling', left } : null;
  }

  /** Lets `situation` be said again at once, however lately it was (a scene setting it up afresh). */
  ready(situation: string): void {
    delete this.cooldownUntil[situation];
  }

  /** Pushes the quiet gap back to cover a line that's still playing. */
  holdFor(seconds: number): void {
    this.speakingUntil = this.time + seconds;
    this.quietUntil = Math.max(this.quietUntil, this.time + seconds + this.minGap / Math.max(0.1, this.chattiness));
  }
}
