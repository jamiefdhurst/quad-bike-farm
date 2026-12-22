// When the browser's sound fails mid-game (#2015). Chrome fires an `error` on the audio context when the audio device or its renderer fails
// ("The AudioContext encountered an error from the audio device or the WebAudio renderer"), seen on GitHub's runners, which have no sound
// card. Its words say nothing of when or whether the sound carried on, and a player it happened to had no sound and nothing to say why. So
// the game logs one line of its own, with the context's state and the game's seeds, asks the context to resume, and if it isn't running
// again a few game seconds on, tells the player once that the sound has stopped and that reloading the page brings it back.
// Pure (no Web Audio): AudioHub.prepare hands it the real context, and tests/soundFailure.test.js a stand-in.

/** The player's one message when the sound can't be brought back (a toast: something that didn't work, interface.md). */
export const SOUND_STOPPED = 'The sound has stopped: reload the page to bring it back.';

/** How many game seconds the context has, after an error, to be running again before the player is told. */
export const RESUME_WAIT_S = 3;

/** The context, as far as this reads it. */
export interface ErringContext {
  readonly state: string;
  resume(): Promise<void>;
  addEventListener(type: 'error', listener: () => void): void;
}

/** What the game hands it: its seeds for the log line, the toast, whether the game is paused, and where the line goes. */
export interface SoundFailureHooks {
  describe(): string;
  tell(text: string): void;
  paused?: () => boolean;
  warn?: (line: string) => void;
}

export class SoundFailure {
  declare ctx: ErringContext;
  declare hooks: SoundFailureHooks;
  /** How many errors the context has fired. */
  declare errors: number;
  /** Game seconds left for the context to be running again, or null when nothing is waited for. */
  declare waiting: number | null;
  /** Whether the resume has been asked for since the last error (not while paused: the unpause asks it). */
  declare asked: boolean;
  /** Whether the player has been told: once a game. */
  declare told: boolean;

  constructor(ctx: ErringContext, hooks: SoundFailureHooks) {
    this.ctx = ctx;
    this.hooks = hooks;
    this.errors = 0;
    this.waiting = null;
    this.asked = false;
    this.told = false;
    ctx.addEventListener('error', () => this.onError());
  }

  /** The context's own error: one line, then the resume, unless the game is paused, as the pause card suspended it on purpose. */
  onError(): void {
    this.errors++;
    // A warning, not an error: the browser's own error is already on the console, and the smoke test fails on that and on its own watch.
    (this.hooks.warn ?? console.warn)(`Audio context error ${this.errors}: the context is ${this.ctx.state} (${this.hooks.describe()}), so it will be asked to resume${this.isPaused() ? ' once the game is unpaused' : ''}`);
    this.waiting = RESUME_WAIT_S;
    this.asked = false;
    if (!this.isPaused()) this.ask();
  }

  /** Each frame with the game's time (AudioHub.update): a context still not running once the wait is over has stopped for good. */
  update(dt: number): void {
    if (this.waiting === null || this.isPaused()) return;
    if (!this.asked) this.ask();
    if (this.ctx.state === 'running') {
      this.waiting = null;
      return;
    }
    this.waiting -= dt;
    if (this.waiting <= 0) this.stopped();
  }

  isPaused(): boolean {
    return this.hooks.paused?.() ?? false;
  }

  ask(): void {
    this.asked = true;
    // A resume refused means the context can't be brought back; one that never settles is caught by the wait in `update`.
    this.ctx.resume().catch(() => this.stopped());
  }

  stopped(): void {
    this.waiting = null;
    if (this.told) return;
    this.told = true;
    this.hooks.tell(SOUND_STOPPED);
  }
}
