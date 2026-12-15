// What the game does "a moment later" (a girl's reply, a hand-over, another pull of the cord), on the game's clock rather than the
// browser's (#256). It runs from the update loop, so it waits while the game is paused and photo mode holds the world still, and it is
// cleared when the day ends, so nothing fires over the recap or into the next day. Pure.

/** Something waiting to run: when, on the game's clock, and what. */
interface Job {
  at: number;
  fn: () => void;
}

export class Later {
  clock: number;
  jobs: Job[];

  constructor() {
    this.clock = 0;
    this.jobs = [];
  }

  /** Runs `fn` once `seconds` of play have passed. */
  add(seconds: number, fn: () => void): void {
    this.jobs.push({ at: this.clock + seconds, fn });
  }

  /** Moves the clock on and runs what is due, oldest first. One that throws doesn't stop the rest; the first error is thrown after. */
  update(dt: number): number {
    this.clock += dt;
    const due = this.jobs.filter((j) => j.at <= this.clock).sort((a, b) => a.at - b.at);
    if (!due.length) return 0;
    this.jobs = this.jobs.filter((j) => j.at > this.clock); // what a job adds as it runs waits for its own time
    let failed: unknown = null;
    for (const j of due) {
      try {
        j.fn();
      } catch (e) {
        failed ??= e;
      }
    }
    if (failed) throw failed;
    return due.length;
  }

  /** Drops everything waiting (the end of the day). */
  clear(): void {
    this.jobs = [];
  }

  get pending(): number {
    return this.jobs.length;
  }
}
