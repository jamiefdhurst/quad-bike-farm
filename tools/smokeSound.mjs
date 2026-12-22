// The smoke test's watch on the sound (#2015). GitHub's Smoke play job has failed on the browser's own words, "The AudioContext encountered
// an error from the audio device or the WebAudio renderer", printed at the end with nothing to say when it came or whether the sound carried
// on. So every audio context the page makes is watched from before the game loads: each error is kept with what the run was doing then
// (`window.smokeDoing`, which the smoke test and smokeActions.mjs set as they go), the game's time and the context's state, and at the end
// the run fails with a line for each saying that and whether the context was running again. It fails as well as the browser's line, never
// instead of it, so a browser that logged nothing still fails. Tested in tests/smokeSound.test.js.

/** Run in the page before it loads (`page.evaluateOnNewDocument`): every context made from now on is watched for its own error. */
export function installSoundWatch() {
  const Base = window.AudioContext;
  if (!Base) return;
  const errors = (window.__soundErrors = []);
  const contexts = (window.__soundContexts = []);
  // Still the browser's class to the game (an instance of it), with a listener added as each is made.
  window.AudioContext = class extends Base {
    constructor(...args) {
      super(...args);
      const index = contexts.push(this) - 1;
      this.addEventListener('error', () => {
        errors.push({ context: index, doing: window.smokeDoing || 'loading, before any stage began', at: window.smokeGameTime ? window.smokeGameTime() : null, state: this.state });
      });
    }
  };
}

/** Run in the page at the end: the errors kept, and each context's state now. */
export function readSoundWatch() {
  return { errors: window.__soundErrors ?? [], states: (window.__soundContexts ?? []).map((c) => c.state) };
}

/** A failure line for each error: what the run was doing, when, the context's state then, and whether it was running again by the end. */
export function soundErrorLines({ errors, states }) {
  return errors.map((e) => {
    const end = states[e.context];
    const after = end === 'running' ? 'running again by the end' : `still ${end ?? 'unknown'} by the end`;
    const when = e.at === null ? '' : `, ${Math.round(e.at)} s of game time`;
    return `sound: the audio context's own error came while ${e.doing}${when}, the context ${e.state} then and ${after}`;
  });
}
